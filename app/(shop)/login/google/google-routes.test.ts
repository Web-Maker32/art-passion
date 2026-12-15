// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const m = vi.hoisted(() => ({
  enabled: vi.fn(() => true),
  begin: vi.fn(),
  take: vi.fn(),
  finish: vi.fn(),
  signIn: vi.fn(),
  setCookie: vi.fn(async () => {}),
  limit: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));
vi.mock("@/lib/customer-google", async () => {
  const actual = await vi.importActual<typeof import("@/lib/customer-google")>(
    "@/lib/customer-google",
  );
  return {
    statesMatch: actual.statesMatch,
    isGoogleLoginEnabled: m.enabled,
    beginGoogleSignIn: m.begin,
    takeGoogleOAuthAttempt: m.take,
    finishGoogleSignIn: m.finish,
    signInWithGoogle: m.signIn,
  };
});
vi.mock("@/lib/customer-session", () => ({ setCustomerSessionCookie: m.setCookie }));
vi.mock("@/lib/rate-limit", () => ({ consumeRateLimit: m.limit }));
vi.mock("@/lib/db", () => ({ prisma: {} }));

import { GET as callback } from "./callback/route";
import { GET as start } from "./route";

const allowed = { allowed: true, remaining: 10, resetAtMs: 0, retryAfterSeconds: 0, backend: "memory" };
const attempt = { state: "state-1", codeVerifier: "verifier-1", next: "/checkout", expiresAt: Date.now() + 60_000 };
const profile = { sub: "g-1", email: "a@gmail.com", emailVerified: true, name: "Ayesha" };

function req(path: string) {
  return new NextRequest(`http://localhost:3000${path}`);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  m.enabled.mockReturnValue(true);
  m.limit.mockResolvedValue(allowed);
  m.take.mockResolvedValue(attempt);
});

describe("GET /login/google", () => {
  it("sends the customer to Google with a safe next page", async () => {
    m.begin.mockResolvedValue(new URL("https://accounts.google.com/o/oauth2/v2/auth?x=1"));
    await expect(start(req("/login/google?next=%2Fcheckout"))).rejects.toThrow(
      "REDIRECT:https://accounts.google.com/o/oauth2/v2/auth?x=1",
    );
    expect(m.begin).toHaveBeenCalledWith("/checkout");
  });

  it("never carries an outside site as the next page", async () => {
    m.begin.mockResolvedValue(new URL("https://accounts.google.com/"));
    await expect(start(req("/login/google?next=https%3A%2F%2Fevil.example"))).rejects.toThrow();
    expect(m.begin).toHaveBeenCalledWith("/account");
  });

  it("goes back to the login page when Google login is switched off", async () => {
    m.begin.mockResolvedValue(null);
    await expect(start(req("/login/google"))).rejects.toThrow("REDIRECT:/login");
  });

  it("is rate limited", async () => {
    m.limit.mockResolvedValue({ ...allowed, allowed: false });
    await expect(start(req("/login/google"))).rejects.toThrow("REDIRECT:/login?error=google_rate_limited");
    expect(m.begin).not.toHaveBeenCalled();
  });
});

describe("GET /login/google/callback", () => {
  const ok = "/login/google/callback?code=code-1&state=state-1";

  it("logs the customer in and returns to where they were going", async () => {
    m.finish.mockResolvedValue(profile);
    m.signIn.mockResolvedValue({ status: "ok", customerId: "cust_1", sessionVersion: 2, created: true, passwordRemoved: false });

    await expect(callback(req(ok))).rejects.toThrow("REDIRECT:/checkout");
    expect(m.finish).toHaveBeenCalledWith("code-1", "verifier-1");
    expect(m.setCookie).toHaveBeenCalledWith("cust_1", 2);
  });

  it("shows the account page notice when an old password was removed", async () => {
    m.finish.mockResolvedValue(profile);
    m.signIn.mockResolvedValue({ status: "ok", customerId: "cust_3", sessionVersion: 1, created: false, passwordRemoved: true });
    await expect(callback(req(ok))).rejects.toThrow(
      "REDIRECT:/account?tab=details&notice=google-linked",
    );
  });

  it("refuses a state that does not match the one we sent", async () => {
    await expect(callback(req("/login/google/callback?code=code-1&state=other"))).rejects.toThrow(
      "REDIRECT:/login?error=google_failed&next=%2Fcheckout",
    );
    expect(m.finish).not.toHaveBeenCalled();
    expect(m.setCookie).not.toHaveBeenCalled();
  });

  it("refuses when the attempt cookie is missing or expired", async () => {
    m.take.mockResolvedValue(null);
    await expect(callback(req(ok))).rejects.toThrow("REDIRECT:/login?error=google_failed");
    expect(m.finish).not.toHaveBeenCalled();
  });

  it("says the sign-in was cancelled when the customer said no on Google", async () => {
    await expect(callback(req("/login/google/callback?error=access_denied&state=state-1"))).rejects.toThrow(
      "REDIRECT:/login?error=google_cancelled&next=%2Fcheckout",
    );
  });

  it("explains unverified emails and emails linked to another Google account", async () => {
    m.finish.mockResolvedValue(profile);
    m.signIn.mockResolvedValueOnce({ status: "unverified" });
    await expect(callback(req(ok))).rejects.toThrow("error=google_unverified");
    m.signIn.mockResolvedValueOnce({ status: "conflict" });
    await expect(callback(req(ok))).rejects.toThrow("error=google_conflict");
    expect(m.setCookie).not.toHaveBeenCalled();
  });

  it("fails gently when Google refuses the code or the database fails", async () => {
    m.finish.mockRejectedValueOnce(new Error("invalid_grant"));
    await expect(callback(req(ok))).rejects.toThrow("REDIRECT:/login?error=google_failed");
    m.finish.mockResolvedValueOnce(profile);
    m.signIn.mockRejectedValueOnce(new Error("db down"));
    await expect(callback(req(ok))).rejects.toThrow("REDIRECT:/login?error=google_failed");
    expect(m.setCookie).not.toHaveBeenCalled();
  });

  it("does nothing when Google login is switched off", async () => {
    m.enabled.mockReturnValue(false);
    await expect(callback(req(ok))).rejects.toThrow("REDIRECT:/login");
    expect(m.take).not.toHaveBeenCalled();
  });
});
