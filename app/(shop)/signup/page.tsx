import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthLink, AuthShell } from "@/components/account/auth-shell";
import { GoogleSignIn } from "@/components/account/google-sign-in";
import { SignUpForm } from "@/components/account/signup-form";
import { getCurrentCustomer, safeNextPath } from "@/lib/customer-auth";
import { isGoogleLoginEnabled } from "@/lib/customer-google";

export const metadata: Metadata = {
  title: "Create an account",
  description: "Create an Art Passion account to save your details and see your orders.",
  robots: { index: false, follow: false },
};

export const instant = false;

type SignUpSearchParams = Promise<{ next?: string | string[] }>;

/**
 * The same view with the default links is the static fallback, so the card
 * is in the first HTML at its final size and nothing moves when the
 * request-time part (cookie, ?next) streams in. Inert until then.
 */
export default function SignUpPage({
  searchParams,
}: {
  searchParams: SignUpSearchParams;
}) {
  return (
    <Suspense
      fallback={
        <div inert>
          <SignUpView nextPath="/account" />
        </div>
      }
    >
      <SignUpContent searchParams={searchParams} />
    </Suspense>
  );
}

async function SignUpContent({
  searchParams,
}: {
  searchParams: SignUpSearchParams;
}) {
  const { next } = await searchParams;
  const nextPath = safeNextPath(typeof next === "string" ? next : undefined);
  if (await getCurrentCustomer()) redirect(nextPath);
  return <SignUpView nextPath={nextPath} />;
}

function SignUpView({ nextPath }: { nextPath: string }) {
  const loginHref =
    nextPath === "/account"
      ? "/login"
      : `/login?next=${encodeURIComponent(nextPath)}`;

  return (
    <AuthShell
      footer={
        <p className="text-muted-foreground">
          Already have an account? <AuthLink href={loginHref}>Log in</AuthLink>
        </p>
      }
      title="Create your account"
      welcome="Save your delivery details and keep track of every order in one place."
    >
      <SignUpForm next={nextPath} />
      {isGoogleLoginEnabled() ? (
        <div className="mt-6">
          <GoogleSignIn next={nextPath} />
        </div>
      ) : null}
      <p className="text-muted-foreground mt-5 text-center text-xs leading-5">
        By creating an account you agree to our{" "}
        <Link
          className="text-foreground hover-fine:hover:underline focus-visible:outline-ring rounded-sm underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
          href="/privacy-policy"
        >
          privacy policy
        </Link>
        .
      </p>
    </AuthShell>
  );
}
