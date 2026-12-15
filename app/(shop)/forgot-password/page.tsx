import type { Metadata } from "next";
import { AuthLink, AuthShell } from "@/components/account/auth-shell";
import { ForgotPasswordForm } from "@/components/account/forgot-password-form";

export const metadata: Metadata = {
  title: "Forgot password",
  description: "Get a link to choose a new Art Passion password.",
  robots: { index: false, follow: false },
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      footer={
        <p className="text-muted-foreground">
          Remembered it? <AuthLink href="/login">Back to log in</AuthLink>
        </p>
      }
      title="Forgot your password?"
      welcome="Enter the email you signed up with and we will send you a link to choose a new one."
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
