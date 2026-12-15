import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FormAlert } from "@/components/account/auth-fields";
import { AuthLink, AuthShell } from "@/components/account/auth-shell";
import { GoogleSignIn } from "@/components/account/google-sign-in";
import { LoginForm } from "@/components/account/login-form";
import { getCurrentCustomer, safeNextPath } from "@/lib/customer-auth";
import { googleErrorMessage, isGoogleLoginEnabled } from "@/lib/customer-google";

export const metadata: Metadata = {
  title: "Log in",
  description: "Log in to your Art Passion account.",
  robots: { index: false, follow: false },
};

// Reads the login cookie, so it renders at request time.
export const instant = false;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; error?: string | string[] }>;
}) {
  const { next, error } = await searchParams;
  const nextPath = safeNextPath(typeof next === "string" ? next : undefined);
  if (await getCurrentCustomer()) redirect(nextPath);

  const googleError = googleErrorMessage(error);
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
      {googleError ? (
        <div className="mb-6">
          <FormAlert tone={error === "google_cancelled" ? "warning" : "error"}>
            {googleError}
          </FormAlert>
        </div>
      ) : null}
      <LoginForm next={nextPath} />
      {isGoogleLoginEnabled() ? (
        <div className="mt-6">
          <GoogleSignIn next={nextPath} />
        </div>
      ) : null}
    </AuthShell>
  );
}
