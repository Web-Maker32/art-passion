import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { FormAlert } from "@/components/account/auth-fields";
import { AuthLink, AuthShell } from "@/components/account/auth-shell";
import { PasswordHelp } from "@/components/account/password-help";
import { canEmailCustomers } from "@/lib/email/customer-email";
import { ResetPasswordForm } from "@/components/account/reset-password-form";
import { isPasswordResetTokenUsable } from "@/lib/customer-password-reset";

export const metadata: Metadata = {
  title: "Choose a new password",
  robots: { index: false, follow: false },
  // The link carries the reset token; never send it on as a referrer.
  referrer: "no-referrer",
};

export const instant = false;

const tokenPattern = /^[a-f0-9]{64}$/i;

type ResetSearchParams = Promise<{ token?: string | string[] }>;

/**
 * The form view is the static fallback (most visitors arrive from a working
 * email link), so the card is in the first HTML at its final size while the
 * token is checked. Inert until the real view replaces it.
 */
export default function ResetPasswordPage({
  searchParams,
}: {
  searchParams: ResetSearchParams;
}) {
  return (
    <Suspense
      fallback={
        <div inert>
          <ResetPasswordView token="" />
        </div>
      }
    >
      <ResetPasswordContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ResetPasswordContent({
  searchParams,
}: {
  searchParams: ResetSearchParams;
}) {
  const { token } = await searchParams;
  await connection();
  const usable =
    typeof token === "string" &&
    tokenPattern.test(token) &&
    (await isPasswordResetTokenUsable(token));
  return <ResetPasswordView token={usable ? token : null} />;
}

/** `token` is null when the link is unusable. */
function ResetPasswordView({ token }: { token: string | null }) {
  return (
    <AuthShell
      footer={
        <p className="text-muted-foreground">
          <AuthLink href="/login">Back to log in</AuthLink>
        </p>
      }
      title="Choose a new password"
      welcome="Pick a new password for your account. You will be logged in straight after."
    >
      {token !== null ? (
        <ResetPasswordForm token={token} />
      ) : (
        <div className="space-y-4">
          <FormAlert tone="error">
            This reset link has expired or was already used. Links work for 1
            hour and only once.
          </FormAlert>
          {canEmailCustomers() ? (
            <p className="text-center text-sm">
              <AuthLink href="/forgot-password">Send me a new link</AuthLink>
            </p>
          ) : (
            <PasswordHelp />
          )}
        </div>
      )}
    </AuthShell>
  );
}
