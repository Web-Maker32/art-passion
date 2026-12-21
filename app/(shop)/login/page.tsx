import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FormAlert } from "@/components/account/auth-fields";
import { AuthLink, AuthShell } from "@/components/account/auth-shell";
import { GoogleSignIn } from "@/components/account/google-sign-in";
import { LoginForm } from "@/components/account/login-form";
import { PasswordHelp } from "@/components/account/password-help";
import { canEmailCustomers } from "@/lib/email/customer-email";
import { getCurrentCustomer, safeNextPath } from "@/lib/customer-auth";
import {
  googleErrorMessage,
  isGoogleLoginEnabled,
} from "@/lib/customer-google";

export const metadata: Metadata = {
  title: "Log in",
  description: "Log in to your Art Passion account.",
  robots: { index: false, follow: false },
};

// Reads the login cookie, so it renders at request time.
export const instant = false;

type LoginSearchParams = Promise<{
  next?: string | string[];
  error?: string | string[];
}>;

/**
 * The same view with the default links is the static fallback, so the card
 * is in the first HTML at its final size and nothing moves when the
 * request-time part (cookie, ?next, ?error) streams in. It is inert until
 * then, so nobody types into a form that is about to be replaced.
 */
export default function LoginPage({
  searchParams,
}: {
  searchParams: LoginSearchParams;
}) {
  return (
    <Suspense
      fallback={
        <div inert>
          <LoginView googleError={null} nextPath="/account" />
        </div>
      }
    >
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginContent({
  searchParams,
}: {
  searchParams: LoginSearchParams;
}) {
  const { next, error } = await searchParams;
  const nextPath = safeNextPath(typeof next === "string" ? next : undefined);
  if (await getCurrentCustomer()) redirect(nextPath);

  return (
    <LoginView
      googleError={googleErrorMessage(error)}
      googleErrorTone={error === "google_cancelled" ? "warning" : "error"}
      nextPath={nextPath}
    />
  );
}

function LoginView({
  nextPath,
  googleError,
  googleErrorTone = "error",
}: {
  nextPath: string;
  googleError: string | null;
  googleErrorTone?: "warning" | "error";
}) {
  const resetByEmail = canEmailCustomers();
  const signupHref =
    nextPath === "/account"
      ? "/signup"
      : `/signup?next=${encodeURIComponent(nextPath)}`;

  return (
    <AuthShell
      footer={
        <>
          <p className="text-muted-foreground">
            New to Art Passion?{" "}
            <AuthLink href={signupHref}>Create an account</AuthLink>
          </p>
          <p className="text-muted-foreground text-xs">
            You can always check out as a guest.
          </p>
        </>
      }
      title="Welcome back"
      welcome="Log in to see your orders and check out faster with your saved details."
    >
      <LoginForm next={nextPath} showForgotLink={resetByEmail} />
      {resetByEmail ? null : (
        <div className="mt-4">
          <PasswordHelp guestHint={false} />
        </div>
      )}
      {isGoogleLoginEnabled() ? (
        <div className="mt-6">
          <GoogleSignIn next={nextPath} />
        </div>
      ) : null}
      {/* Next to the Google button it is about, and below the form, so it
          streams in without pushing the email form down. */}
      {googleError ? (
        <div className="mt-6">
          <FormAlert tone={googleErrorTone}>{googleError}</FormAlert>
        </div>
      ) : null}
    </AuthShell>
  );
}
