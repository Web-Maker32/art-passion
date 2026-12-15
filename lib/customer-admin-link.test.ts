import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { db } = vi.hoisted(() => ({
  db: { customer: { findUnique: vi.fn() } },
}));

vi.mock("@/lib/db", () => ({ prisma: db }));
vi.mock("@/lib/env", () => ({ env: { ADMIN_EMAIL: " Owner@ArtPassion.pk " } }));

import {
  canSeeAdminLink,
  customerSeesAdminLink,
  isOwnerEmail,
} from "@/lib/customer-admin-link";

const OWNER = "owner@artpassion.pk";
const CUSTOMER = "ayesha@example.com";
const verifiedAt = new Date("2026-12-10T00:00:00Z");

beforeEach(() => {
  vi.clearAllMocks();
});

describe("isOwnerEmail", () => {
  it("matches ADMIN_EMAIL ignoring case and spaces", () => {
    expect(isOwnerEmail("OWNER@artpassion.pk")).toBe(true);
    expect(isOwnerEmail(CUSTOMER)).toBe(false);
  });

  it("never matches when ADMIN_EMAIL is unset or blank", () => {
    expect(isOwnerEmail(OWNER, "")).toBe(false);
    expect(isOwnerEmail("", "   ")).toBe(false);
  });
});

describe("canSeeAdminLink", () => {
  const google = { googleSub: "g-123", emailVerifiedAt: verifiedAt, passwordHash: null };
  const password = { googleSub: null, emailVerifiedAt: null, passwordHash: "$2a$12$hash" };

  it("shows for the owner's verified Google account", () => {
    expect(canSeeAdminLink({ email: OWNER, ...google })).toBe(true);
  });

  it("shows for the owner's password account", () => {
    expect(canSeeAdminLink({ email: OWNER, ...password })).toBe(true);
  });

  it("does not show for a Google account whose email is not verified", () => {
    expect(
      canSeeAdminLink({ email: OWNER, googleSub: "g-123", emailVerifiedAt: null, passwordHash: null }),
    ).toBe(false);
  });

  it("never shows for a normal customer, however they log in", () => {
    expect(canSeeAdminLink({ email: CUSTOMER, ...google })).toBe(false);
    expect(canSeeAdminLink({ email: CUSTOMER, ...password })).toBe(false);
  });

  it("never shows when ADMIN_EMAIL is unset", () => {
    expect(canSeeAdminLink({ email: OWNER, ...password }, "")).toBe(false);
  });
});

describe("customerSeesAdminLink", () => {
  it("rules out a normal customer by email alone, with no database lookup", async () => {
    await expect(customerSeesAdminLink("cust_2", CUSTOMER)).resolves.toBe(false);
    expect(db.customer.findUnique).not.toHaveBeenCalled();
  });

  it("checks the owner's account in the database", async () => {
    db.customer.findUnique.mockResolvedValueOnce({
      email: OWNER,
      googleSub: "g-123",
      emailVerifiedAt: verifiedAt,
      passwordHash: null,
    });
    await expect(customerSeesAdminLink("cust_1", OWNER)).resolves.toBe(true);
    expect(db.customer.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "cust_1" } }),
    );
  });

  it("hides it when the owner's account is gone", async () => {
    db.customer.findUnique.mockResolvedValueOnce(null);
    await expect(customerSeesAdminLink("cust_gone", OWNER)).resolves.toBe(false);
  });
});
