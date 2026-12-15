import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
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

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next } = await searchParams;
  const nextPath = safeNextPath(typeof next === "string" ? next : undefined);
  if (await getCurrentCustomer()) redirect(nextPath);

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
