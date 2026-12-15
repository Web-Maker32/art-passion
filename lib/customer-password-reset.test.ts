import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { db, tx } = vi.hoisted(() => {
  const tx = {
    customerPasswordReset: {
      updateMany: vi.fn(),
      findUniqueOrThrow: vi.fn(),
    },
    customer: { update: vi.fn() },
  };
  return {
    tx,
    db: {
      customer: { findUnique: vi.fn() },
      customerPasswordReset: {
        updateMany: vi.fn((args: unknown) => ({ op: "updateMany", args })),
        create: vi.fn((args: unknown) => ({ op: "create", args })),
        findUnique: vi.fn(),
      },
      $transaction: vi.fn(async (arg: unknown) =>
        typeof arg === "function" ? (arg as (t: typeof tx) => unknown)(tx) : arg,
      ),
    },
  };
});

vi.mock("@/lib/db", () => ({ prisma: db }));
vi.mock("@/lib/customer-auth", () => ({
  hashCustomerPassword: vi.fn(async (password: string) => `hashed:${password}`),
}));

import {
  createPasswordResetToken,
  hashResetToken,
  isPasswordResetTokenUsable,
  PASSWORD_RESET_TTL_MS,
  resetPasswordWithToken,
} from "@/lib/customer-password-reset";

const now = new Date("2026-12-09T10:00:00Z");

beforeEach(() => {
  vi.clearAllMocks();
});

describe("password reset tokens", () => {
  it("returns null for an email without an account and stores nothing", async () => {
    db.customer.findUnique.mockResolvedValue(null);
    expect(await createPasswordResetToken("nobody@example.com", now)).toBeNull();
    expect(db.customerPasswordReset.create).not.toHaveBeenCalled();
  });

  it("stores only the hash, expires in 1 hour and ends older links", async () => {
    db.customer.findUnique.mockResolvedValue({ id: "cust_1", name: "Ayesha" });
    const reset = await createPasswordResetToken("ayesha@example.com", now);

    expect(reset?.token).toMatch(/^[a-f0-9]{64}$/);
    const stored = db.customerPasswordReset.create.mock.calls[0]?.[0] as {
      data: { tokenHash: string; expiresAt: Date };
    };
    expect(stored.data.tokenHash).toBe(
      createHash("sha256").update(reset!.token).digest("hex"),
    );
    expect(stored.data.tokenHash).not.toBe(reset!.token);
    expect(stored.data.expiresAt.getTime()).toBe(now.getTime() + PASSWORD_RESET_TTL_MS);
    expect(db.customerPasswordReset.updateMany).toHaveBeenCalledWith({
      where: { customerId: "cust_1", usedAt: null },
      data: { usedAt: now },
    });
  });

  it("treats used and expired links as unusable", async () => {
    const token = "b".repeat(64);
    db.customerPasswordReset.findUnique.mockResolvedValueOnce({
      usedAt: null,
      expiresAt: new Date(now.getTime() + 1000),
    });
    expect(await isPasswordResetTokenUsable(token, now)).toBe(true);
    db.customerPasswordReset.findUnique.mockResolvedValueOnce({
      usedAt: now,
      expiresAt: new Date(now.getTime() + 1000),
    });
    expect(await isPasswordResetTokenUsable(token, now)).toBe(false);
    db.customerPasswordReset.findUnique.mockResolvedValueOnce({
      usedAt: null,
      expiresAt: now,
    });
    expect(await isPasswordResetTokenUsable(token, now)).toBe(false);
  });

  it("claims the link only if unused and unexpired, then ends other logins", async () => {
    const token = "c".repeat(64);
    tx.customerPasswordReset.updateMany.mockResolvedValue({ count: 1 });
    tx.customerPasswordReset.findUniqueOrThrow.mockResolvedValue({ customerId: "cust_1" });
    tx.customer.update.mockResolvedValue({ id: "cust_1", sessionVersion: 4 });

    expect(await resetPasswordWithToken(token, "new password", now)).toEqual({
      customerId: "cust_1",
      sessionVersion: 4,
    });
    expect(tx.customerPasswordReset.updateMany).toHaveBeenCalledWith({
      where: { tokenHash: hashResetToken(token), usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    expect(tx.customer.update).toHaveBeenCalledWith({
      where: { id: "cust_1" },
      data: { passwordHash: "hashed:new password", sessionVersion: { increment: 1 }, emailVerifiedAt: now },
      select: { id: true, sessionVersion: true },
    });
  });

  it("changes nothing when the link was already used", async () => {
    tx.customerPasswordReset.updateMany.mockResolvedValue({ count: 0 });
    expect(await resetPasswordWithToken("d".repeat(64), "new password", now)).toBeNull();
    expect(tx.customer.update).not.toHaveBeenCalled();
  });
});
