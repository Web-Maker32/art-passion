import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const m = vi.hoisted(() => ({
  limit: vi.fn(),
  resetLimit: vi.fn(async () => {}),
  verify: vi.fn(),
  create: vi.fn(),
  current: vi.fn(),
  bump: vi.fn(async () => {}),
  delay: vi.fn(async () => {}),
  setCookie: vi.fn(async () => {}),
  destroyCookie: vi.fn(async () => {}),
  readSession: vi.fn(),
  createToken: vi.fn(),
  resetWithToken: vi.fn(),
  sendEmail: vi.fn(async () => true),
  after: vi.fn((task: () => Promise<void>) => task()),
}));

const allowed = { allowed: true, remaining: 4, resetAtMs: 0, retryAfterSeconds: 0, backend: "memory" };
const blocked = { allowed: false, remaining: 0, resetAtMs: 0, retryAfterSeconds: 600, backend: "memory" };

vi.mock("next/server", () => ({ after: m.after }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));
vi.mock("@/lib/rate-limit", () => ({ consumeRateLimit: m.limit, resetRateLimit: m.resetLimit }));
vi.mock("@/lib/customer-auth", async () => {
  const { safeNextPath } = await vi.importActual<typeof import("@/lib/customer-auth")>(
    "@/lib/customer-auth",
  );
  return {
    safeNextPath,
    verifyCustomerCredentials: m.verify,
    createCustomer: m.create,
    getCurrentCustomer: m.current,
    bumpCustomerSessionVersion: m.bump,
    delay: m.delay,
    customerLoginFailureDelayMs: 600,
  };
});
vi.mock("@/lib/customer-session", () => ({
  setCustomerSessionCookie: m.setCookie,
  destroyCustomerSessionCookie: m.destroyCookie,
  readCustomerSession: m.readSession,
}));
vi.mock("@/lib/customer-password-reset", () => ({
  createPasswordResetToken: m.createToken,
  resetPasswordWithToken: m.resetWithToken,
  hashResetToken: (token: string) => `hash-of-${token}`,
}));
vi.mock("@/lib/email/send-password-reset", () => ({ sendPasswordResetEmail: m.sendEmail }));
const emailing = vi.hoisted(() => ({ customers: true }));
vi.mock("@/lib/email/customer-email", () => ({ canEmailCustomers: () => emailing.customers }));
vi.mock("@/lib/db", () => ({ prisma: {} }));

import {
  logIn,
  logOut,
  requestPasswordReset,
  resetPassword,
  signUp,
} from "@/actions/customer-auth";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  m.limit.mockResolvedValue(allowed);
});

describe("logIn", () => {
  const input = { email: "Ayesha@Example.com", password: "long enough" };

  it("gives one generic message for a wrong password, after a delay", async () => {
    m.verify.mockResolvedValue(null);
    expect(await logIn(input)).toEqual({
      success: false,
      message: "That email and password do not match.",
    });
    expect(m.delay).toHaveBeenCalled();
    expect(m.setCookie).not.toHaveBeenCalled();
  });

  it("counts attempts per IP and per email before checking the password", async () => {
    m.verify.mockResolvedValue(null);
    await logIn(input);
    expect(m.limit).toHaveBeenCalledWith("customerLogin", { email: "ayesha@example.com" });
  });

  it("stops when rate limited, without checking the password", async () => {
    m.limit.mockResolvedValue(blocked);
    const result = await logIn(input);
    expect(result).toMatchObject({ success: false, retryAfterSeconds: 600 });
    expect(m.verify).not.toHaveBeenCalled();
  });

  it("logs in and returns to a safe page", async () => {
    m.verify.mockResolvedValue({ customerId: "cust_1", sessionVersion: 3 });
    await expect(logIn(input, "/checkout")).rejects.toThrow("REDIRECT:/checkout");
    expect(m.setCookie).toHaveBeenCalledWith("cust_1", 3);
    expect(m.resetLimit).toHaveBeenCalledWith("customerLogin", { email: "ayesha@example.com" });
  });

  it("never redirects to another site after login", async () => {
    m.verify.mockResolvedValue({ customerId: "cust_1", sessionVersion: 0 });
    await expect(logIn(input, "https://evil.example")).rejects.toThrow("REDIRECT:/account");
  });
});

describe("signUp", () => {
  const input = { name: "Ayesha Khan", email: "ayesha@example.com", password: "long enough" };

  it("creates the account and logs in", async () => {
    m.create.mockResolvedValue({ status: "created", customerId: "cust_9", sessionVersion: 0 });
    await expect(signUp(input)).rejects.toThrow("REDIRECT:/account");
    expect(m.setCookie).toHaveBeenCalledWith("cust_9", 0);
  });

  it("shows an inline error when the email already has an account", async () => {
    m.create.mockResolvedValue({ status: "exists" });
    const result = await signUp(input);
    expect(result).toMatchObject({ success: false, fieldErrors: { email: expect.stringContaining("already exists") } });
    expect(m.setCookie).not.toHaveBeenCalled();
  });

  it("refuses a filled-in honeypot", async () => {
    const result = await signUp({ ...input, honeypot: "bot" });
    expect(result.success).toBe(false);
    expect(m.create).not.toHaveBeenCalled();
  });

  it("is rate limited per IP", async () => {
    m.limit.mockResolvedValue(blocked);
    expect(await signUp(input)).toMatchObject({ success: false, retryAfterSeconds: 600 });
    expect(m.limit).toHaveBeenCalledWith("customerSignup");
    expect(m.create).not.toHaveBeenCalled();
  });
});

describe("requestPasswordReset", () => {
  it("answers the same way for known and unknown emails", async () => {
    m.createToken.mockResolvedValueOnce({ token: "t".repeat(64), customerId: "cust_1", name: "Ayesha" });
    const known = await requestPasswordReset({ email: "ayesha@example.com" });
    m.createToken.mockResolvedValueOnce(null);
    const unknown = await requestPasswordReset({ email: "nobody@example.com" });

    expect(known).toEqual({ success: true });
    expect(unknown).toEqual({ success: true });
    expect(m.sendEmail).toHaveBeenCalledTimes(1);
    expect(m.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: "ayesha@example.com", token: "t".repeat(64) }),
    );
  });

  it("makes the token and sends the email after the response", async () => {
    m.createToken.mockResolvedValue(null);
    await requestPasswordReset({ email: "ayesha@example.com" });
    expect(m.after).toHaveBeenCalledTimes(1);
  });

  it("makes no reset link while customers cannot be emailed", async () => {
    emailing.customers = false;
    try {
      expect(await requestPasswordReset({ email: "ayesha@example.com" })).toEqual({ success: true });
      expect(m.createToken).not.toHaveBeenCalled();
      expect(m.sendEmail).not.toHaveBeenCalled();
    } finally {
      emailing.customers = true;
    }
  });

  it("is rate limited per IP and email", async () => {
    m.limit.mockResolvedValue(blocked);
    expect(await requestPasswordReset({ email: "ayesha@example.com" })).toMatchObject({
      success: false,
      retryAfterSeconds: 600,
    });
    expect(m.limit).toHaveBeenCalledWith("passwordReset", { email: "ayesha@example.com" });
    expect(m.createToken).not.toHaveBeenCalled();
  });
});

describe("resetPassword", () => {
  const token = "a".repeat(64);

  it("says when the link is used or expired", async () => {
    m.resetWithToken.mockResolvedValue(null);
    expect(await resetPassword({ token, password: "new password" })).toMatchObject({
      success: false,
      message: expect.stringContaining("expired or was already used"),
    });
    expect(m.setCookie).not.toHaveBeenCalled();
  });

  it("logs in with the new session version after a reset", async () => {
    m.resetWithToken.mockResolvedValue({ customerId: "cust_1", sessionVersion: 5 });
    await expect(resetPassword({ token, password: "new password" })).rejects.toThrow(
      "REDIRECT:/account",
    );
    expect(m.setCookie).toHaveBeenCalledWith("cust_1", 5);
  });

  it("does not use up the rate limit on a too-short password", async () => {
    const result = await resetPassword({ token, password: "short" });
    expect(result.success).toBe(false);
    expect(m.limit).not.toHaveBeenCalled();
  });
});

describe("logOut", () => {
  const session = { customerId: "cust_1", sessionVersion: 2, expiresAt: Date.now() + 1000 };

  it("ends the session server-side, clears the cookie and goes home", async () => {
    m.readSession.mockResolvedValue(session);
    await expect(logOut()).rejects.toThrow("REDIRECT:/");
    expect(m.bump).toHaveBeenCalledWith("cust_1");
    expect(m.destroyCookie).toHaveBeenCalled();
  });

  it("does not need an account lookup, so an old cookie still logs out", async () => {
    // e.g. the session version no longer matches: getCurrentCustomer would say null.
    m.current.mockResolvedValue(null);
    m.readSession.mockResolvedValue(session);
    await expect(logOut()).rejects.toThrow("REDIRECT:/");
    expect(m.current).not.toHaveBeenCalled();
    expect(m.bump).toHaveBeenCalledWith("cust_1");
  });

  it("still clears the cookie and goes home when the database fails", async () => {
    m.readSession.mockResolvedValue(session);
    m.bump.mockRejectedValueOnce(new Error("database down"));
    await expect(logOut()).rejects.toThrow("REDIRECT:/");
    expect(m.destroyCookie).toHaveBeenCalled();
  });

  it("still clears the cookie when reading the session fails", async () => {
    m.readSession.mockRejectedValueOnce(new Error("bad cookie"));
    await expect(logOut()).rejects.toThrow("REDIRECT:/");
    expect(m.bump).not.toHaveBeenCalled();
    expect(m.destroyCookie).toHaveBeenCalled();
  });

  it("clears the cookie even when nobody is logged in", async () => {
    m.readSession.mockResolvedValue(null);
    await expect(logOut()).rejects.toThrow("REDIRECT:/");
    expect(m.bump).not.toHaveBeenCalled();
    expect(m.destroyCookie).toHaveBeenCalled();
  });
});
