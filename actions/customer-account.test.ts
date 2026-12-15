import bcrypt from "bcryptjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const m = vi.hoisted(() => ({
  current: vi.fn(),
  findUnique: vi.fn(),
  update: vi.fn(),
  limit: vi.fn(),
  setCookie: vi.fn(async () => {}),
  delay: vi.fn(async () => {}),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db", () => ({
  prisma: { customer: { findUnique: m.findUnique, update: m.update } },
}));
vi.mock("@/lib/customer-auth", () => ({
  getCurrentCustomer: m.current,
  hashCustomerPassword: (password: string) => bcrypt.hash(password, 4),
  delay: m.delay,
  customerLoginFailureDelayMs: 600,
}));
vi.mock("@/lib/customer-session", () => ({ setCustomerSessionCookie: m.setCookie }));
vi.mock("@/lib/rate-limit", () => ({ consumeRateLimit: m.limit }));

import { setCustomerPassword } from "@/actions/customer-account";

const allowed = { allowed: true, remaining: 4, resetAtMs: 0, retryAfterSeconds: 0, backend: "memory" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  m.current.mockResolvedValue({ id: "cust_1", email: "a@gmail.com" });
  m.limit.mockResolvedValue(allowed);
  m.update.mockResolvedValue({ id: "cust_1", sessionVersion: 5 });
});

describe("setCustomerPassword", () => {
  it("lets a Google-only customer set a password without a current one", async () => {
    m.findUnique.mockResolvedValue({ passwordHash: null });

    const result = await setCustomerPassword({ newPassword: "brand new pass" });

    expect(result).toMatchObject({ success: true, message: expect.stringContaining("Password set") });
    const data = m.update.mock.calls[0]?.[0].data;
    expect(await bcrypt.compare("brand new pass", data.passwordHash)).toBe(true);
    expect(data.sessionVersion).toEqual({ increment: 1 });
    // This device stays logged in with the new version.
    expect(m.setCookie).toHaveBeenCalledWith("cust_1", 5);
  });

  it("needs the right current password to change an existing one", async () => {
    m.findUnique.mockResolvedValue({ passwordHash: bcrypt.hashSync("old password", 4) });

    const wrong = await setCustomerPassword({ currentPassword: "guess", newPassword: "brand new pass" });
    expect(wrong).toMatchObject({
      success: false,
      fieldErrors: { currentPassword: "That is not your current password." },
    });
    expect(m.delay).toHaveBeenCalled();
    expect(m.update).not.toHaveBeenCalled();

    const right = await setCustomerPassword({ currentPassword: "old password", newPassword: "brand new pass" });
    expect(right).toMatchObject({ success: true, message: expect.stringContaining("Password changed") });
  });

  it("counts attempts against the customer's login budget", async () => {
    m.limit.mockResolvedValue({ ...allowed, allowed: false, retryAfterSeconds: 300 });
    expect(await setCustomerPassword({ newPassword: "brand new pass" })).toMatchObject({
      success: false,
      retryAfterSeconds: 300,
    });
    expect(m.limit).toHaveBeenCalledWith("customerLogin", { email: "a@gmail.com" });
    expect(m.update).not.toHaveBeenCalled();
  });

  it("refuses a short password and a logged-out visitor", async () => {
    expect(await setCustomerPassword({ newPassword: "short" })).toMatchObject({
      success: false,
      fieldErrors: { newPassword: expect.any(String) },
    });
    m.current.mockResolvedValue(null);
    expect(await setCustomerPassword({ newPassword: "brand new pass" })).toMatchObject({
      success: false,
      loggedOut: true,
    });
    expect(m.update).not.toHaveBeenCalled();
  });
});
