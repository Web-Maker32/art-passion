import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { db, cookieStore } = vi.hoisted(() => ({
  db: {
    customer: { findUnique: vi.fn(), update: vi.fn(), create: vi.fn() },
  },
  cookieStore: { get: vi.fn(), set: vi.fn() },
}));

vi.mock("@/lib/db", () => ({ prisma: db }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => cookieStore) }));

import { Prisma } from "@/generated/prisma/client";
import {
  decodeGoogleOAuthAttempt,
  encodeGoogleOAuthAttempt,
  googleErrorMessage,
  googleProfileFromClaims,
  isGoogleLoginEnabled,
  signInWithGoogle,
  statesMatch,
  takeGoogleOAuthAttempt,
  type GoogleProfile,
} from "@/lib/customer-google";

const now = Date.parse("2026-12-09T10:00:00Z");
const clientId = "client-123.apps.googleusercontent.com";

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Google login switch", () => {
  it("is off unless both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set", async () => {
    expect(isGoogleLoginEnabled()).toBe(false);

    for (const [id, secret, expected] of [
      ["id", "", false],
      ["", "secret", false],
      ["  ", "secret", false],
      ["id", "secret", true],
    ] as const) {
      vi.resetModules();
      vi.stubEnv("GOOGLE_CLIENT_ID", id);
      vi.stubEnv("GOOGLE_CLIENT_SECRET", secret);
      const fresh = await import("@/lib/customer-google");
      expect(fresh.isGoogleLoginEnabled(), `${id}/${secret}`).toBe(expected);
    }
  });

  it("sends customers to Google with state, PKCE and the account chooser", async () => {
    vi.resetModules();
    vi.stubEnv("GOOGLE_CLIENT_ID", clientId);
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "secret");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://artpassion.pk");
    const fresh = await import("@/lib/customer-google");

    const url = await fresh.beginGoogleSignIn("/checkout", now);
    expect(url?.origin).toBe("https://accounts.google.com");
    expect(url?.searchParams.get("client_id")).toBe(clientId);
    expect(url?.searchParams.get("redirect_uri")).toBe(
      "https://artpassion.pk/login/google/callback",
    );
    expect(url?.searchParams.get("scope")).toBe("openid profile email");
    expect(url?.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url?.searchParams.get("prompt")).toBe("select_account");

    const [name, value, options] = cookieStore.set.mock.calls[0]!;
    expect(name).toBe("ap_google_oauth");
    expect(options).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/login/google", maxAge: 600 });
    const attempt = fresh.decodeGoogleOAuthAttempt(value, now);
    expect(attempt).toMatchObject({ next: "/checkout", state: url?.searchParams.get("state") });
    // The verifier stays in our cookie; only its hash goes to Google.
    expect(url?.toString()).not.toContain(attempt!.codeVerifier);
  });
});

describe("the attempt cookie", () => {
  const attempt = { state: "s1", codeVerifier: "v1", next: "/account", expiresAt: now + 60_000 };

  it("round-trips and refuses tampering or expiry", () => {
    const value = encodeGoogleOAuthAttempt(attempt);
    expect(decodeGoogleOAuthAttempt(value, now)).toEqual(attempt);
    expect(decodeGoogleOAuthAttempt(value, now + 60_000)).toBeNull();

    const forged = Buffer.from(JSON.stringify({ ...attempt, next: "/admin" })).toString("base64url");
    expect(decodeGoogleOAuthAttempt(`${forged}.${value.split(".")[1]}`, now)).toBeNull();
    expect(decodeGoogleOAuthAttempt("garbage", now)).toBeNull();
    expect(decodeGoogleOAuthAttempt(undefined, now)).toBeNull();
  });

  it("is deleted as soon as it is read, so it works once", async () => {
    cookieStore.get.mockReturnValue({ value: encodeGoogleOAuthAttempt(attempt) });
    expect(await takeGoogleOAuthAttempt(now)).toEqual(attempt);
    expect(cookieStore.set).toHaveBeenCalledWith(
      "ap_google_oauth",
      "",
      expect.objectContaining({ maxAge: 0, path: "/login/google" }),
    );
  });

  it("compares state exactly", () => {
    expect(statesMatch("abc", "abc")).toBe(true);
    expect(statesMatch("abc", "abd")).toBe(false);
    expect(statesMatch("abc", "abcd")).toBe(false);
  });
});

describe("reading Google's ID token claims", () => {
  const claims = {
    iss: "https://accounts.google.com",
    aud: clientId,
    exp: now / 1000 + 300,
    sub: "1234567890",
    email: "Ayesha@Gmail.com",
    email_verified: true,
    name: "Ayesha Khan",
  };

  it("keeps the id, lowercased email, verified flag and name", () => {
    expect(googleProfileFromClaims(claims, clientId, now)).toEqual({
      sub: "1234567890",
      email: "ayesha@gmail.com",
      emailVerified: true,
      name: "Ayesha Khan",
    });
  });

  it("refuses tokens for another app, from another issuer, or expired", () => {
    expect(googleProfileFromClaims({ ...claims, aud: "someone-else" }, clientId, now)).toBeNull();
    expect(googleProfileFromClaims({ ...claims, iss: "https://evil.example" }, clientId, now)).toBeNull();
    expect(googleProfileFromClaims({ ...claims, exp: now / 1000 - 1 }, clientId, now)).toBeNull();
    expect(googleProfileFromClaims({ ...claims, sub: "" }, clientId, now)).toBeNull();
    expect(googleProfileFromClaims({ ...claims, email: undefined }, clientId, now)).toBeNull();
    expect(googleProfileFromClaims(null, clientId, now)).toBeNull();
  });

  it("treats a missing verified flag as not verified, and a missing name as none", () => {
    const rest: Record<string, unknown> = { ...claims };
    delete rest.email_verified;
    delete rest.name;
    expect(googleProfileFromClaims(rest, clientId, now)).toMatchObject({
      emailVerified: false,
      name: null,
    });
  });
});

describe("matching a Google profile to a customer", () => {
  const profile: GoogleProfile = {
    sub: "g-1",
    email: "ayesha@gmail.com",
    emailVerified: true,
    name: "Ayesha Khan",
  };
  const at = new Date(now);

  it("logs in the customer already linked to this Google account", async () => {
    db.customer.findUnique.mockResolvedValueOnce({ id: "cust_1", sessionVersion: 4 });
    expect(await signInWithGoogle(profile, at)).toEqual({
      status: "ok",
      customerId: "cust_1",
      sessionVersion: 4,
      created: false,
      passwordRemoved: false,
    });
    expect(db.customer.update).not.toHaveBeenCalled();
    expect(db.customer.create).not.toHaveBeenCalled();
  });

  it("refuses an email Google has not verified, unless already linked", async () => {
    db.customer.findUnique.mockResolvedValueOnce(null);
    expect(await signInWithGoogle({ ...profile, emailVerified: false }, at)).toEqual({
      status: "unverified",
    });
    expect(db.customer.create).not.toHaveBeenCalled();
  });

  it("links to an account whose email was already proven, keeping its password", async () => {
    db.customer.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: "cust_2",
        googleSub: null,
        emailVerifiedAt: new Date("2026-12-01"),
        passwordHash: "$2a$hash",
      });
    db.customer.update.mockResolvedValue({ id: "cust_2", sessionVersion: 1 });

    const result = await signInWithGoogle(profile, at);

    expect(db.customer.update).toHaveBeenCalledWith({
      where: { id: "cust_2" },
      data: { googleSub: "g-1", emailVerifiedAt: new Date("2026-12-01") },
      select: { id: true, sessionVersion: true },
    });
    expect(result).toMatchObject({ status: "ok", customerId: "cust_2", passwordRemoved: false });
  });

  it("links to an unproven account but removes its password and ends its logins", async () => {
    db.customer.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "cust_3", googleSub: null, emailVerifiedAt: null, passwordHash: "$2a$hash" });
    db.customer.update.mockResolvedValue({ id: "cust_3", sessionVersion: 2 });

    const result = await signInWithGoogle(profile, at);

    expect(db.customer.update).toHaveBeenCalledWith({
      where: { id: "cust_3" },
      data: {
        googleSub: "g-1",
        emailVerifiedAt: at,
        passwordHash: null,
        sessionVersion: { increment: 1 },
      },
      select: { id: true, sessionVersion: true },
    });
    expect(result).toEqual({
      status: "ok",
      customerId: "cust_3",
      sessionVersion: 2,
      created: false,
      passwordRemoved: true,
    });
  });

  it("will not move an email that is linked to a different Google account", async () => {
    db.customer.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "cust_4", googleSub: "g-other", emailVerifiedAt: at, passwordHash: null });
    expect(await signInWithGoogle(profile, at)).toEqual({ status: "conflict" });
    expect(db.customer.update).not.toHaveBeenCalled();
  });

  it("creates a new customer with no password", async () => {
    db.customer.findUnique.mockResolvedValue(null);
    db.customer.create.mockResolvedValue({ id: "cust_new", sessionVersion: 0 });

    const result = await signInWithGoogle(profile, at);

    expect(db.customer.create).toHaveBeenCalledWith({
      data: {
        email: "ayesha@gmail.com",
        name: "Ayesha Khan",
        passwordHash: null,
        googleSub: "g-1",
        emailVerifiedAt: at,
      },
      select: { id: true, sessionVersion: true },
    });
    expect(result).toMatchObject({ status: "ok", customerId: "cust_new", created: true });
  });

  it("uses the start of the email as the name when Google gives none", async () => {
    db.customer.findUnique.mockResolvedValue(null);
    db.customer.create.mockResolvedValue({ id: "cust_new", sessionVersion: 0 });
    await signInWithGoogle({ ...profile, name: null }, at);
    expect(db.customer.create.mock.calls[0]?.[0].data.name).toBe("ayesha");
  });

  it("looks again once if two sign-ins race to create the same customer", async () => {
    db.customer.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "cust_race", sessionVersion: 0 });
    db.customer.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "test",
      }),
    );
    expect(await signInWithGoogle(profile, at)).toMatchObject({ status: "ok", customerId: "cust_race" });
  });
});

describe("googleErrorMessage", () => {
  it("only knows its own codes", () => {
    expect(googleErrorMessage("google_cancelled")).toContain("cancelled");
    expect(googleErrorMessage("toString")).toBeNull();
    expect(googleErrorMessage("<script>")).toBeNull();
    expect(googleErrorMessage(["google_failed"])).toBeNull();
  });
});
