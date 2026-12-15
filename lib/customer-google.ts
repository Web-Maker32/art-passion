import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import * as arctic from "arctic";
import { cookies } from "next/headers";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { getSiteUrl } from "@/lib/seo/site-url";

/**
 * "Continue with Google" for customers, with the small `arctic` OAuth client.
 * Google only proves who the customer is; the login itself is our normal
 * customer session cookie.
 */

export const GOOGLE_START_PATH = "/login/google";
export const GOOGLE_CALLBACK_PATH = "/login/google/callback";
export const googleOAuthCookieName = "ap_google_oauth";
/** The customer has 10 minutes on Google's screens before the attempt expires. */
export const GOOGLE_OAUTH_TTL_SECONDS = 600;
const googleScopes = ["openid", "profile", "email"];
const googleIssuers = new Set(["https://accounts.google.com", "accounts.google.com"]);

function googleCredentials(): { clientId: string; clientSecret: string } | null {
  const clientId = env.GOOGLE_CLIENT_ID;
  const clientSecret = env.GOOGLE_CLIENT_SECRET;
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

/** The button is shown only when both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set. */
export function isGoogleLoginEnabled(): boolean {
  return googleCredentials() !== null;
}

export function googleRedirectUri(): string {
  return `${getSiteUrl()}${GOOGLE_CALLBACK_PATH}`;
}

function googleClient(): { client: arctic.Google; clientId: string } | null {
  const credentials = googleCredentials();
  if (!credentials) return null;
  return {
    client: new arctic.Google(
      credentials.clientId,
      credentials.clientSecret,
      googleRedirectUri(),
    ),
    clientId: credentials.clientId,
  };
}

// --- The short-lived cookie that carries state and the PKCE verifier --------

export type GoogleOAuthAttempt = {
  state: string;
  codeVerifier: string;
  next: string;
  expiresAt: number;
};

function signAttempt(payload: string): string {
  return createHmac("sha256", env.CUSTOMER_SESSION_SECRET)
    .update(`google-oauth:${payload}`)
    .digest("hex");
}

export function encodeGoogleOAuthAttempt(attempt: GoogleOAuthAttempt): string {
  const payload = Buffer.from(JSON.stringify(attempt), "utf8").toString("base64url");
  return `${payload}.${signAttempt(payload)}`;
}

export function decodeGoogleOAuthAttempt(
  value: string | undefined,
  now: number = Date.now(),
): GoogleOAuthAttempt | null {
  if (!value) return null;
  const separator = value.lastIndexOf(".");
  if (separator <= 0) return null;
  const payload = value.slice(0, separator);
  const signature = value.slice(separator + 1);
  if (!/^[a-f0-9]{64}$/i.test(signature)) return null;
  const expected = Buffer.from(signAttempt(payload), "hex");
  const actual = Buffer.from(signature, "hex");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as
      | Partial<GoogleOAuthAttempt>
      | null;
    if (
      !parsed ||
      typeof parsed.state !== "string" ||
      typeof parsed.codeVerifier !== "string" ||
      typeof parsed.next !== "string" ||
      typeof parsed.expiresAt !== "number" ||
      parsed.expiresAt <= now
    ) {
      return null;
    }
    return {
      state: parsed.state,
      codeVerifier: parsed.codeVerifier,
      next: parsed.next,
      expiresAt: parsed.expiresAt,
    };
  } catch {
    return null;
  }
}

const attemptCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  // Lax: Google sends the customer back with a top-level GET, which Lax allows.
  sameSite: "lax" as const,
  // Only the callback ever needs it.
  path: GOOGLE_START_PATH,
};

/**
 * Starts a sign-in: remembers state, verifier and where to go afterwards in a
 * signed cookie, and returns Google's consent URL. Null when Google login is off.
 */
export async function beginGoogleSignIn(next: string, now: number = Date.now()): Promise<URL | null> {
  const google = googleClient();
  if (!google) return null;
  const state = arctic.generateState();
  const codeVerifier = arctic.generateCodeVerifier();
  const url = google.client.createAuthorizationURL(state, codeVerifier, googleScopes);
  // Let customers with several Google accounts choose which one to use.
  url.searchParams.set("prompt", "select_account");
  (await cookies()).set(
    googleOAuthCookieName,
    encodeGoogleOAuthAttempt({
      state,
      codeVerifier,
      next,
      expiresAt: now + GOOGLE_OAUTH_TTL_SECONDS * 1000,
    }),
    { ...attemptCookieOptions, maxAge: GOOGLE_OAUTH_TTL_SECONDS },
  );
  return url;
}

/** Reads the attempt cookie and deletes it, so each attempt can finish once. */
export async function takeGoogleOAuthAttempt(now: number = Date.now()): Promise<GoogleOAuthAttempt | null> {
  const store = await cookies();
  const value = store.get(googleOAuthCookieName)?.value;
  store.set(googleOAuthCookieName, "", { ...attemptCookieOptions, maxAge: 0 });
  return decodeGoogleOAuthAttempt(value, now);
}

export function statesMatch(expected: string, received: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b);
}

// --- Who Google says the customer is ---------------------------------------

export type GoogleProfile = {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
};

/**
 * The ID token comes straight from Google's token endpoint over TLS, so its
 * claims can be read without checking the signature (OpenID Connect 3.1.3.7).
 * The issuer, audience and expiry are still checked.
 */
export function googleProfileFromClaims(
  claims: unknown,
  clientId: string,
  now: number = Date.now(),
): GoogleProfile | null {
  if (typeof claims !== "object" || claims === null) return null;
  const c = claims as Record<string, unknown>;
  const audience = Array.isArray(c.aud) ? c.aud : [c.aud];
  if (typeof c.iss !== "string" || !googleIssuers.has(c.iss)) return null;
  if (!audience.includes(clientId)) return null;
  if (typeof c.exp !== "number" || c.exp * 1000 <= now) return null;
  if (typeof c.sub !== "string" || !c.sub || c.sub.length > 255) return null;
  if (typeof c.email !== "string") return null;
  const email = c.email.trim().toLowerCase();
  if (!email || email.length > 254 || !email.includes("@")) return null;
  const name = typeof c.name === "string" ? c.name.trim().slice(0, 100) : "";
  return {
    sub: c.sub,
    email,
    emailVerified: c.email_verified === true || c.email_verified === "true",
    name: name.length >= 2 ? name : null,
  };
}

/** Swaps Google's one-time code for the customer's Google profile. */
export async function finishGoogleSignIn(
  code: string,
  codeVerifier: string,
  now: number = Date.now(),
): Promise<GoogleProfile | null> {
  const google = googleClient();
  if (!google) return null;
  const tokens = await google.client.validateAuthorizationCode(code, codeVerifier);
  return googleProfileFromClaims(arctic.decodeIdToken(tokens.idToken()), google.clientId, now);
}

// --- Matching the Google profile to a customer -----------------------------

export type GoogleSignInResult =
  | {
      status: "ok";
      customerId: string;
      sessionVersion: number;
      created: boolean;
      /** An unproven old password was removed when Google was linked. */
      passwordRemoved: boolean;
    }
  | { status: "unverified" }
  | { status: "conflict" };

function fallbackName(email: string): string {
  const local = email.split("@")[0] ?? "";
  return local.length >= 2 ? local.slice(0, 100) : "Customer";
}

/**
 * 1. A customer already linked to this Google account: log them in.
 * 2. A customer with the same (Google-verified) email: link Google to it.
 *    Sign-up never proved that the email belonged to whoever chose the
 *    password, so if it was never proven, the old password is removed and
 *    older logins end. Otherwise someone could sign up with another person's
 *    email first and keep a way into their account.
 * 3. Otherwise: a new customer with no password.
 */
export async function signInWithGoogle(
  profile: GoogleProfile,
  now: Date = new Date(),
  attempt = 0,
): Promise<GoogleSignInResult> {
  const linked = await prisma.customer.findUnique({
    where: { googleSub: profile.sub },
    select: { id: true, sessionVersion: true },
  });
  if (linked) {
    return {
      status: "ok",
      customerId: linked.id,
      sessionVersion: linked.sessionVersion,
      created: false,
      passwordRemoved: false,
    };
  }

  if (!profile.emailVerified) return { status: "unverified" };

  const existing = await prisma.customer.findUnique({
    where: { email: profile.email },
    select: { id: true, googleSub: true, emailVerifiedAt: true, passwordHash: true },
  });

  try {
    if (existing) {
      // Already linked to a different Google account with this address.
      if (existing.googleSub) return { status: "conflict" };
      const proven = existing.emailVerifiedAt !== null;
      const updated = await prisma.customer.update({
        where: { id: existing.id },
        data: {
          googleSub: profile.sub,
          emailVerifiedAt: existing.emailVerifiedAt ?? now,
          ...(proven ? {} : { passwordHash: null, sessionVersion: { increment: 1 } }),
        },
        select: { id: true, sessionVersion: true },
      });
      return {
        status: "ok",
        customerId: updated.id,
        sessionVersion: updated.sessionVersion,
        created: false,
        passwordRemoved: !proven && existing.passwordHash !== null,
      };
    }

    const created = await prisma.customer.create({
      data: {
        email: profile.email,
        name: profile.name ?? fallbackName(profile.email),
        passwordHash: null,
        googleSub: profile.sub,
        emailVerifiedAt: now,
      },
      select: { id: true, sessionVersion: true },
    });
    return {
      status: "ok",
      customerId: created.id,
      sessionVersion: created.sessionVersion,
      created: true,
      passwordRemoved: false,
    };
  } catch (error) {
    // Two sign-ins raced (same email or same Google id): look again once.
    if (
      attempt === 0 &&
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return signInWithGoogle(profile, now, 1);
    }
    throw error;
  }
}

export const googleErrorMessages = {
  google_cancelled: "Google sign-in was cancelled. You can try again or use your email instead.",
  google_failed: "We could not sign you in with Google. Please try again.",
  google_unverified: "Google has not verified that email address yet, so we cannot use it to log you in.",
  google_conflict:
    "This email is already linked to a different Google account. Use that Google account, or log in with your password.",
  google_rate_limited: "Too many attempts. Please wait a few minutes and try again.",
} as const;

export type GoogleErrorCode = keyof typeof googleErrorMessages;

export function googleErrorMessage(value: unknown): string | null {
  return typeof value === "string" && Object.hasOwn(googleErrorMessages, value)
    ? googleErrorMessages[value as GoogleErrorCode]
    : null;
}
