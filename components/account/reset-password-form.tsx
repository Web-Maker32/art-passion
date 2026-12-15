"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { resetPassword } from "@/actions/customer-auth";
import {
  FormAlert,
  PasswordField,
  SubmitButton,
} from "@/components/account/auth-fields";
import { useAuthSubmit } from "@/components/account/use-auth-submit";
import {
  PASSWORD_MIN_LENGTH,
  resetPasswordSchema,
  type ResetPasswordInput,
} from "@/lib/customer-schema";

export function ResetPasswordForm({ token }: { token: string }) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ResetPasswordInput>({
    mode: "onTouched",
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { token, password: "" },
  });
  const { pending, alert, run } = useAuthSubmit(setError);

  return (
    <form
      aria-busy={pending}
      className="space-y-5"
      method="post"
      noValidate
      onSubmit={handleSubmit((values) => run(() => resetPassword(values)))}
    >
      <input type="hidden" {...register("token")} />
      <PasswordField
        autoComplete="new-password"
        error={errors.password?.message ?? errors.token?.message}
        hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}
        id="reset-password"
        label="New password"
        {...register("password")}
      />
      {alert ? <FormAlert tone={alert.tone}>{alert.message}</FormAlert> : null}
      <SubmitButton pending={pending} pendingLabel="Saving…">
        Save new password
      </SubmitButton>
    </form>
  );
}
