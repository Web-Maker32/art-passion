"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { requestPasswordReset } from "@/actions/customer-auth";
import {
  AuthField,
  FormAlert,
  SubmitButton,
} from "@/components/account/auth-fields";
import { useAuthSubmit } from "@/components/account/use-auth-submit";
import {
  forgotPasswordSchema,
  type ForgotPasswordInput,
} from "@/lib/customer-schema";

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ForgotPasswordInput>({
    mode: "onTouched",
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });
  const { pending, alert, run } = useAuthSubmit(setError);

  if (sent) {
    // The same message whether or not the email has an account.
    return (
      <FormAlert tone="success">
        <p className="font-semibold">Check your email</p>
        <p className="text-muted-foreground mt-1">
          If an account uses that address, we have sent a link to choose a new
          password. It works for 1 hour. Check your spam folder if it does not
          arrive in a few minutes.
        </p>
      </FormAlert>
    );
  }

  return (
    <form
      aria-busy={pending}
      className="space-y-5"
      method="post"
      noValidate
      onSubmit={handleSubmit((values) =>
        run(() => requestPasswordReset(values), () => setSent(true)),
      )}
    >
      <AuthField
        autoCapitalize="none"
        autoComplete="email"
        error={errors.email?.message}
        id="forgot-email"
        inputMode="email"
        label="Email"
        spellCheck={false}
        type="email"
        {...register("email")}
      />
      {alert ? <FormAlert tone={alert.tone}>{alert.message}</FormAlert> : null}
      <SubmitButton pending={pending} pendingLabel="Sending…">
        Send reset link
      </SubmitButton>
    </form>
  );
}
