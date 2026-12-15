import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { env } from "@/lib/env";

/**
 * Customer login cookie. Deliberately separate from the admin session: its own
 * name, its own secret and a different signing label, so a customer cookie can
 * never verify as an admin cookie or the other way round.
 */
export const customerSessionCookieName = "ap_customer_session";
/**
 * A login lasts CUSTOMER_SESSION_DAYS (400 by default, the longest browsers
 * allow), or until the customer logs out. The same length is used for the
 * cookie's max-age and for the expiry signed inside it.
 */
export const customerSessionTtlMs = env.CUSTOMER_SESSION_DAYS * 24 * 60 * 60 * 1000;
const customerSessionMaxAgeSeconds = customerSessionTtlMs / 1000;

const signaturePattern = /^[a-f0-9]{64}$/i;

export type CustomerSession = {
  customerId: string;
  sessionVersion: number;
  expiresAt: number;
};

function sign(payload: string): string {
  return createHmac("sha256", env.CUSTOMER_SESSION_SECRET)
    .update(`customer-session:${payload}`)
    .digest("hex");
}

function decodePayload(payload: string): CustomerSession | null {
  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as Partial<CustomerSession> | null;
    if (
      !parsed ||
      typeof parsed.customerId !== "string" ||
      !parsed.customerId ||
      typeof parsed.sessionVersion !== "number" ||
      !Number.isInteger(parsed.sessionVersion) ||
      parsed.sessionVersion < 0 ||
      typeof parsed.expiresAt !== "number" ||
      !Number.isFinite(parsed.expiresAt)
    ) {
      return null;
    }
    return {
      customerId: parsed.customerId,
      sessionVersion: parsed.sessionVersion,
      expiresAt: parsed.expiresAt,
    };
  } catch {
    return null;
  }
}

/** `<base64url payload>.<hmac>`; the expiry is inside the signed payload. */
export function createCustomerSessionCookieValue(
  customerId: string,
  sessionVersion: number,
  now: number = Date.now(),
): string {
  const payload = Buffer.from(
    JSON.stringify({
      customerId,
      sessionVersion,
      expiresAt: now + customerSessionTtlMs,
    }),
    "utf8",
  ).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

/** Constant-time signature check; null for anything not a live session. */
export function verifyCustomerSessionCookie(
  value: string | undefined,
  now: number = Date.now(),
): CustomerSession | null {
  if (!value) return null;
  const separator = value.lastIndexOf(".");
  if (separator <= 0) return null;

  const payload = value.slice(0, separator);
  const signature = value.slice(separator + 1);
  if (!signaturePattern.test(signature)) return null;

  const expected = Buffer.from(sign(payload), "hex");
  const actual = Buffer.from(signature, "hex");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return null;
  }

  const session = decodePayload(payload);
  if (!session || session.expiresAt <= now) return null;
  return session;
}

export async function readCustomerSession(): Promise<CustomerSession | null> {
  const value = (await cookies()).get(customerSessionCookieName)?.value;
  // cacheComponents: read the clock only once the render is at request time.
  await io();
  return verifyCustomerSessionCookie(value, Date.now());
}

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  // Lax so the customer stays logged in when arriving from an email or
  // WhatsApp link. Server actions are POSTs and keep Next's origin check.
  sameSite: "lax" as const,
  path: "/",
};

export async function setCustomerSessionCookie(
  customerId: string,
  sessionVersion: number,
): Promise<void> {
  (await cookies()).set(
    customerSessionCookieName,
    createCustomerSessionCookieValue(customerId, sessionVersion),
    { ...cookieOptions, maxAge: customerSessionMaxAgeSeconds },
  );
}

export async function destroyCustomerSessionCookie(): Promise<void> {
  (await cookies()).set(customerSessionCookieName, "", {
    ...cookieOptions,
    maxAge: 0,
  });
}
