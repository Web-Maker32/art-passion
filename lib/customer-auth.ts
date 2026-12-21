import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { readCustomerSession } from "@/lib/customer-session";

export const CUSTOMER_BCRYPT_COST = 12;
export const customerLoginFailureDelayMs = 600;

// Unknown emails still pay the bcrypt cost, so timing does not reveal which
// addresses have accounts.
const dummyPasswordHash = bcrypt.hashSync("art-passion-customer-equalizer", 12);

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function hashCustomerPassword(password: string): Promise<string> {
  return bcrypt.hash(password, CUSTOMER_BCRYPT_COST);
}

/** What pages and checkout may see. Never includes the password hash. */
export type CustomerProfile = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  addressLine1: string | null;
  city: string | null;
  province: string | null;
  postalCode: string | null;
};

const profileSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  addressLine1: true,
  city: true,
  province: true,
  postalCode: true,
} as const;

export async function createCustomer(input: {
  name: string;
  email: string;
  password: string;
}): Promise<
  | { status: "created"; customerId: string; sessionVersion: number }
  | { status: "exists" }
> {
  const passwordHash = await hashCustomerPassword(input.password);
  try {
    const customer = await prisma.customer.create({
      data: { name: input.name, email: input.email, passwordHash },
      select: { id: true, sessionVersion: true },
    });
    return {
      status: "created",
      customerId: customer.id,
      sessionVersion: customer.sessionVersion,
    };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return { status: "exists" };
    }
    throw error;
  }
}

export async function verifyCustomerCredentials(input: {
  email: string;
  password: string;
}): Promise<{ customerId: string; sessionVersion: number } | null> {
  const customer = await prisma.customer.findUnique({
    where: { email: input.email },
    select: { id: true, passwordHash: true, sessionVersion: true },
  });
  // No account, or a Google-only account with no password: same work, same answer.
  if (!customer?.passwordHash) {
    await bcrypt.compare(input.password, dummyPasswordHash);
    return null;
  }
  const matches = await bcrypt.compare(input.password, customer.passwordHash);
  return matches
    ? { customerId: customer.id, sessionVersion: customer.sessionVersion }
    : null;
}

/**
 * The logged-in customer, or null. The cookie must be valid AND match the
 * customer's current session version, so logging out or resetting the
 * password ends every older login. Cached for one request.
 */
export const getCurrentCustomer = cache(
  async (): Promise<CustomerProfile | null> => {
    const session = await readCustomerSession();
    if (!session) return null;
    const customer = await prisma.customer.findUnique({
      where: { id: session.customerId },
      select: { ...profileSelect, sessionVersion: true },
    });
    if (!customer || customer.sessionVersion !== session.sessionVersion) {
      return null;
    }
    return {
      id: customer.id,
      name: customer.name,
      email: customer.email,
      phone: customer.phone,
      addressLine1: customer.addressLine1,
      city: customer.city,
      province: customer.province,
      postalCode: customer.postalCode,
    };
  },
);

/** Only same-site paths are allowed as a post-login destination. */
export function safeNextPath(value: unknown): string {
  if (typeof value !== "string") return "/account";
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/account";
  }
  // Browsers drop tabs and newlines from URLs, so "/\t/evil.com" would
  // become "//evil.com". Refuse control characters, then confirm the path
  // still resolves to this site.
  if (/[\u0000-\u001f\u007f]/.test(value)) return "/account";
  const base = "https://same-site.invalid";
  let pathname: string;
  try {
    const url = new URL(value, base);
    if (url.origin !== base) return "/account";
    // The browser's view of the path, so "/./admin" counts as "/admin".
    pathname = url.pathname;
  } catch {
    return "/account";
  }
  if (/^\/(admin|login|signup|forgot-password|reset-password)(\/|$)/.test(pathname)) {
    return "/account";
  }
  return value.slice(0, 300);
}

/** Page guard: sends logged-out visitors to /login and back afterwards. */
export async function requireCustomer(nextPath: string): Promise<CustomerProfile> {
  const customer = await getCurrentCustomer();
  if (customer) return customer;
  redirect(`/login?next=${encodeURIComponent(safeNextPath(nextPath))}`);
}

/** How this customer can log in, for the account page. */
export async function getCustomerLoginMethods(
  customerId: string,
): Promise<{ hasPassword: boolean; google: boolean }> {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: { passwordHash: true, googleSub: true },
  });
  return {
    hasPassword: Boolean(customer?.passwordHash),
    google: Boolean(customer?.googleSub),
  };
}

/** Ends every login for this customer. No error if the account is gone. */
export async function bumpCustomerSessionVersion(customerId: string): Promise<void> {
  await prisma.customer.updateMany({
    where: { id: customerId },
    data: { sessionVersion: { increment: 1 } },
  });
}
