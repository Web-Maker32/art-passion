import type { Metadata } from "next";
import { connection } from "next/server";
import { FormAlert } from "@/components/account/auth-fields";
import { AuthLink, AuthShell } from "@/components/account/auth-shell";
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

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  await connection();
  const usable =
    typeof token === "string" &&
    tokenPattern.test(token) &&
    (await isPasswordResetTokenUsable(token));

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
      {usable ? (
        <ResetPasswordForm token={token} />
      ) : (
        <div className="space-y-4">
          <FormAlert tone="error">
            This reset link has expired or was already used. Links work for 1
            hour and only once.
          </FormAlert>
          <p className="text-center text-sm">
            <AuthLink href="/forgot-password">Send me a new link</AuthLink>
          </p>
        </div>
      )}
    </AuthShell>
  );
}
