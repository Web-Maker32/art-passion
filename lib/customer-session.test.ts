import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

import {
  createAdminSessionCookieValue,
  verifyAdminSessionCookie,
} from "@/lib/admin-session";
import {
  createCustomerSessionCookieValue,
  customerSessionTtlMs,
  verifyCustomerSessionCookie,
} from "@/lib/customer-session";

describe("customer session cookie", () => {
  it("round-trips and lasts 400 days when CUSTOMER_SESSION_DAYS is not set", () => {
    const now = Date.now();
    const value = createCustomerSessionCookieValue("cust_1", 2, now);
    const session = verifyCustomerSessionCookie(value, now + 1000);

    expect(session).toEqual({
      customerId: "cust_1",
      sessionVersion: 2,
      expiresAt: now + customerSessionTtlMs,
    });
    expect(customerSessionTtlMs).toBe(400 * 24 * 60 * 60 * 1000);
  });

  it("uses CUSTOMER_SESSION_DAYS for both the signed expiry and the cookie max-age", async () => {
    vi.resetModules();
    vi.stubEnv("CUSTOMER_SESSION_DAYS", "30");
    try {
      const set = vi.fn();
      const { cookies } = await import("next/headers");
      vi.mocked(cookies).mockResolvedValue({ set } as never);
      const fresh = await import("@/lib/customer-session");

      expect(fresh.customerSessionTtlMs).toBe(30 * 24 * 60 * 60 * 1000);
      await fresh.setCustomerSessionCookie("cust_1", 0);
      expect(set).toHaveBeenCalledWith(
        "ap_customer_session",
        expect.any(String),
        expect.objectContaining({ maxAge: 30 * 24 * 60 * 60, httpOnly: true }),
      );
    } finally {
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });

  it("rejects an expired cookie", () => {
    const now = Date.now();
    const value = createCustomerSessionCookieValue("cust_1", 0, now);
    expect(verifyCustomerSessionCookie(value, now + customerSessionTtlMs)).toBeNull();
  });

  it("rejects a cookie whose customer id was changed", () => {
    const value = createCustomerSessionCookieValue("cust_1", 0);
    const [, signature] = value.split(".");
    const forged = Buffer.from(
      JSON.stringify({
        customerId: "cust_victim",
        sessionVersion: 0,
        expiresAt: Date.now() + 1000,
      }),
    ).toString("base64url");
    expect(verifyCustomerSessionCookie(`${forged}.${signature}`)).toBeNull();
  });

  it("rejects malformed values", () => {
    for (const value of [undefined, "", "abc", "abc.def", ".".repeat(5)]) {
      expect(verifyCustomerSessionCookie(value)).toBeNull();
    }
  });

  it("keeps customer and admin cookies apart", () => {
    // An admin cookie never works as a customer login, and the reverse.
    const admin = createAdminSessionCookieValue("user_admin", 0);
    const customer = createCustomerSessionCookieValue("cust_1", 0);
    expect(verifyCustomerSessionCookie(admin)).toBeNull();
    expect(verifyAdminSessionCookie(customer)).toBeNull();
  });
});
