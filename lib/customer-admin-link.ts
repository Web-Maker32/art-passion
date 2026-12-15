import "server-only";

import { cache } from "react";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";

/** How the customer's account can log in, as stored. */
export type AdminLinkAccount = {
  email: string;
  emailVerifiedAt: Date | null;
  googleSub: string | null;
  passwordHash: string | null;
};

function normaliseEmail(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

/** True when the email is the owner's (ADMIN_EMAIL), ignoring case and spaces. */
export function isOwnerEmail(
  email: string,
  adminEmail: string | undefined = env.ADMIN_EMAIL,
): boolean {
  const owner = normaliseEmail(adminEmail);
  return owner !== "" && normaliseEmail(email) === owner;
}

/**
 * Whether this customer account sees the "Go to admin" link: its email is the
 * owner's, and it is either a Google account whose email Google verified or
 * a password account.
 *
 * This only shows a shortcut. It grants nothing: /admin keeps its own login
 * and session (requireAdmin in lib/admin-auth.ts, used by the admin
 * layouts and actions), which never read the customer session.
 */
export function canSeeAdminLink(
  account: AdminLinkAccount,
  adminEmail: string | undefined = env.ADMIN_EMAIL,
): boolean {
  if (!isOwnerEmail(account.email, adminEmail)) return false;
  const verifiedGoogle = account.googleSub !== null && account.emailVerifiedAt !== null;
  const passwordAccount = account.passwordHash !== null;
  return verifiedGoogle || passwordAccount;
}

/**
 * Server-side check for the logged-in customer. Most customers are ruled out
 * by email alone, with no extra query. Cached for one request, so the header
 * and the account page share one lookup (cache keys on the two strings).
 */
export const customerSeesAdminLink = cache(
  async (customerId: string, email: string): Promise<boolean> => {
    if (!isOwnerEmail(email)) return false;
    const account = await prisma.customer.findUnique({
      where: { id: customerId },
      select: { email: true, emailVerifiedAt: true, googleSub: true, passwordHash: true },
    });
    return account ? canSeeAdminLink(account) : false;
  },
);
