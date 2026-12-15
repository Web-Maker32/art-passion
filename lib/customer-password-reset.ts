import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import { hashCustomerPassword } from "@/lib/customer-auth";

/** Reset links work for one hour and only once. */
export const PASSWORD_RESET_TTL_MS = 1000 * 60 * 60;

export function hashResetToken(token: string): string {
  return createHash("sha256").update(token.toLowerCase()).digest("hex");
}

/**
 * Creates a reset link token for the account with this email, or returns null
 * when there is no such account. Callers must answer the same way either way.
 * Older unused links for the account stop working.
 */
export async function createPasswordResetToken(
  email: string,
  now: Date = new Date(),
): Promise<{ token: string; customerId: string; name: string } | null> {
  const customer = await prisma.customer.findUnique({
    where: { email },
    select: { id: true, name: true },
  });
  if (!customer) return null;

  const token = randomBytes(32).toString("hex");
  await prisma.$transaction([
    prisma.customerPasswordReset.updateMany({
      where: { customerId: customer.id, usedAt: null },
      data: { usedAt: now },
    }),
    prisma.customerPasswordReset.create({
      data: {
        customerId: customer.id,
        tokenHash: hashResetToken(token),
        expiresAt: new Date(now.getTime() + PASSWORD_RESET_TTL_MS),
      },
    }),
  ]);
  return { token, customerId: customer.id, name: customer.name };
}

/** True while a token is unused and unexpired. Used to show the reset form. */
export async function isPasswordResetTokenUsable(
  token: string,
  now: Date = new Date(),
): Promise<boolean> {
  const reset = await prisma.customerPasswordReset.findUnique({
    where: { tokenHash: hashResetToken(token) },
    select: { usedAt: true, expiresAt: true },
  });
  return Boolean(reset && !reset.usedAt && reset.expiresAt > now);
}

/**
 * Sets the new password and uses up the token in one transaction. Bumps the
 * session version, so every existing login (including a thief's) ends.
 * Returns null when the token is unknown, used or expired.
 */
export async function resetPasswordWithToken(
  token: string,
  password: string,
  now: Date = new Date(),
): Promise<{ customerId: string; sessionVersion: number } | null> {
  const passwordHash = await hashCustomerPassword(password);
  return prisma.$transaction(async (transaction) => {
    // Claim the token first; the usedAt/expiresAt condition makes a second,
    // concurrent use of the same link find nothing to claim.
    const claimed = await transaction.customerPasswordReset.updateMany({
      where: {
        tokenHash: hashResetToken(token),
        usedAt: null,
        expiresAt: { gt: now },
      },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) return null;

    const reset = await transaction.customerPasswordReset.findUniqueOrThrow({
      where: { tokenHash: hashResetToken(token) },
      select: { customerId: true },
    });
    const customer = await transaction.customer.update({
      where: { id: reset.customerId },
      // Opening the emailed link proves the customer owns the address.
      data: { passwordHash, sessionVersion: { increment: 1 }, emailVerifiedAt: now },
      select: { id: true, sessionVersion: true },
    });
    return { customerId: customer.id, sessionVersion: customer.sessionVersion };
  });
}
