import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { verifyOrderAccessToken } from "@/lib/crypto";
import { env } from "@/lib/env";

const orderNumberPattern = /^AP-\d{4}-\d{4,}$/;
const tokenPattern = /^[a-f0-9]{64}$/i;
const signaturePattern = /^[a-f0-9]{64}$/i;
/**
 * Order links (URL token or cookie) work for this long after the order is
 * placed. The server enforces it from the order's createdAt, so an old link
 * or a copied cookie stops working even if the browser keeps it. Tracking by
 * order number and phone at /track-order is not affected.
 */
export const ORDER_LINK_LIFETIME_DAYS = 30;
const ORDER_LINK_LIFETIME_MS = ORDER_LINK_LIFETIME_DAYS * 24 * 60 * 60 * 1000;
const cookieMaxAge = ORDER_LINK_LIFETIME_DAYS * 24 * 60 * 60;

export function isOrderLinkExpired(
  orderCreatedAt: Date,
  now: Date = new Date(),
): boolean {
  return now.getTime() - orderCreatedAt.getTime() > ORDER_LINK_LIFETIME_MS;
}

function getCookieName(orderNumber: string): string {
  return `ap_order_${orderNumber}`;
}

function signOrderAccess(orderNumber: string, token: string): string {
  return createHmac("sha256", env.ORDER_ACCESS_SECRET)
    .update(`order-access:${orderNumber}:${token}`)
    .digest("hex");
}

export function createOrderAccessCookieValue(
  orderNumber: string,
  token: string,
): string {
  return `${orderNumber}.${token}.${signOrderAccess(orderNumber, token)}`;
}

export type OrderAccessCookie = {
  orderNumber: string;
  token: string;
};

export function parseOrderAccessCookieValue(
  value: string | undefined,
): OrderAccessCookie | null {
  if (!value) return null;

  const parts = value.split(".");
  if (parts.length !== 3) return null;

  const [orderNumber, token, signature] = parts;
  if (
    !orderNumberPattern.test(orderNumber) ||
    !tokenPattern.test(token) ||
    !signaturePattern.test(signature)
  ) {
    return null;
  }

  const expected = Buffer.from(signOrderAccess(orderNumber, token), "hex");
  const actual = Buffer.from(signature, "hex");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return null;
  }

  return { orderNumber, token };
}

export function selectOrderAccessToken({
  orderNumber,
  storedHash,
  orderCreatedAt,
  urlToken,
  cookieValue,
  now = new Date(),
}: {
  orderNumber: string;
  storedHash: string | null;
  /** Required so no caller can skip the link lifetime check. */
  orderCreatedAt: Date;
  urlToken?: string | null;
  cookieValue?: string | null;
  now?: Date;
}): string | null {
  if (!storedHash) return null;
  if (isOrderLinkExpired(orderCreatedAt, now)) return null;

  const cookie = parseOrderAccessCookieValue(cookieValue ?? undefined);
  const cookieToken = cookie?.orderNumber === orderNumber ? cookie.token : null;

  for (const candidate of [urlToken ?? null, cookieToken]) {
    if (candidate && verifyOrderAccessToken(candidate, storedHash)) {
      return candidate;
    }
  }

  return null;
}

export async function setOrderAccessCookie(
  orderNumber: string,
  token: string,
): Promise<void> {
  if (!orderNumberPattern.test(orderNumber) || !tokenPattern.test(token)) {
    throw new Error("Cannot store an invalid order access token.");
  }

  const cookieStore = await cookies();
  cookieStore.set(
    getCookieName(orderNumber),
    createOrderAccessCookieValue(orderNumber, token),
    {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/order",
      maxAge: cookieMaxAge,
    },
  );
}

/**
 * Remembers the order just placed, for /checkout only. Placing an order
 * clears the cart, and the action's refresh re-renders /checkout with an
 * empty cart before the browser reaches the confirmation page; without this
 * hint /checkout would send the customer to /cart. It holds only the order
 * number: the order page still checks the access token or the /order cookie.
 */
const LAST_ORDER_COOKIE = "ap_last_order";
const LAST_ORDER_MAX_AGE_SECONDS = 30 * 60;

export async function setLastOrderCookie(orderNumber: string): Promise<void> {
  if (!orderNumberPattern.test(orderNumber)) return;
  const cookieStore = await cookies();
  cookieStore.set(LAST_ORDER_COOKIE, orderNumber, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/checkout",
    maxAge: LAST_ORDER_MAX_AGE_SECONDS,
  });
}

export async function getLastOrderNumber(): Promise<string | null> {
  const cookieStore = await cookies();
  const value = cookieStore.get(LAST_ORDER_COOKIE)?.value;
  return value && orderNumberPattern.test(value) ? value : null;
}

export async function getOrderAccessCookieValue(
  orderNumber: string,
): Promise<string | null> {
  if (!orderNumberPattern.test(orderNumber)) return null;

  const cookieStore = await cookies();
  return cookieStore.get(getCookieName(orderNumber))?.value ?? null;
}
