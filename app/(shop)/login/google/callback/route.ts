import type { NextRequest } from "next/server";
import { redirect } from "next/navigation";
import { safeNextPath } from "@/lib/customer-auth";
import {
  finishGoogleSignIn,
  isGoogleLoginEnabled,
  signInWithGoogle,
  statesMatch,
  takeGoogleOAuthAttempt,
  type GoogleErrorCode,
  type GoogleSignInResult,
} from "@/lib/customer-google";
import { setCustomerSessionCookie } from "@/lib/customer-session";
import { logger } from "@/lib/logger";
import { consumeRateLimit } from "@/lib/rate-limit";

/** Back to the login page with a friendly message, keeping where they were going. */
function backToLogin(code: GoogleErrorCode, next: string): never {
  const keepNext = next === "/account" ? "" : `&next=${encodeURIComponent(next)}`;
  redirect(`/login?error=${code}${keepNext}`);
}

/** Google sends the customer back here with a one-time code. */
export async function GET(request: NextRequest): Promise<never> {
  if (!isGoogleLoginEnabled()) redirect("/login");

  // Read and clear the attempt cookie first, so it can only be used once.
  const attempt = await takeGoogleOAuthAttempt();
  const next = safeNextPath(attempt?.next);

  const params = request.nextUrl.searchParams;
  const googleError = params.get("error");
  if (googleError) {
    backToLogin(googleError === "access_denied" ? "google_cancelled" : "google_failed", next);
  }

  const code = params.get("code");
  const state = params.get("state");
  if (!attempt || !code || !state || !statesMatch(attempt.state, state)) {
    backToLogin("google_failed", next);
  }

  const limit = await consumeRateLimit("googleLogin", { requestHeaders: request.headers });
  if (!limit.allowed) backToLogin("google_rate_limited", next);

  let result: GoogleSignInResult | null = null;
  try {
    const profile = await finishGoogleSignIn(code, attempt.codeVerifier);
    if (profile) result = await signInWithGoogle(profile);
  } catch {
    // Never log the code, tokens or the customer's email.
    logger.error("customer_google_failed");
  }

  if (!result) backToLogin("google_failed", next);
  if (result.status === "unverified") backToLogin("google_unverified", next);
  if (result.status === "conflict") backToLogin("google_conflict", next);

  await setCustomerSessionCookie(result.customerId, result.sessionVersion);
  // Tell customers whose old, unproven password was removed, so they can set one.
  redirect(result.passwordRemoved ? "/account?tab=details&notice=google-linked" : next);
}
