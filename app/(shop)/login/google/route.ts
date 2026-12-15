import type { NextRequest } from "next/server";
import { redirect } from "next/navigation";
import { safeNextPath } from "@/lib/customer-auth";
import { beginGoogleSignIn } from "@/lib/customer-google";
import { consumeRateLimit } from "@/lib/rate-limit";

/** Starts "Continue with Google": sends the customer to Google's consent screen. */
export async function GET(request: NextRequest): Promise<never> {
  const next = safeNextPath(request.nextUrl.searchParams.get("next") ?? undefined);

  const limit = await consumeRateLimit("googleLogin", { requestHeaders: request.headers });
  if (!limit.allowed) redirect("/login?error=google_rate_limited");

  const url = await beginGoogleSignIn(next);
  // Google login is switched off (no client id or secret): use the normal page.
  if (!url) redirect("/login");
  redirect(url.toString());
}
