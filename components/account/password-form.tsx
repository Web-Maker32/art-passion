"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { setCustomerPassword } from "@/actions/customer-account";
import {
  FormAlert,
  PasswordField,
  SubmitButton,
  waitMessage,
} from "@/components/account/auth-fields";
import {
  PASSWORD_MIN_LENGTH,
  setPasswordSchema,
  type SetPasswordInput,
} from "@/lib/customer-schema";

/**
 * Customers who signed up with Google set a password here; everyone else can
 * change theirs (the current one is then required).
 */
export function PasswordForm({ hasPassword, email }: { hasPassword: boolean; email: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<
    { tone: "success" | "error" | "warning"; message: string } | null
  >(null);
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm<SetPasswordInput>({
    mode: "onTouched",
    resolver: zodResolver(setPasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "" },
  });

  const submit = handleSubmit((values) => {
    if (hasPassword && !values.currentPassword) {
      setError("currentPassword", { message: "Enter your current password." });
      return;
    }
    setStatus(null);
    startTransition(async () => {
      const result = await setCustomerPassword(values);
      if (result.success) {
        reset({ currentPassword: "", newPassword: "" });
        setStatus({ tone: "success", message: result.message });
        router.refresh();
        return;
      }
      if (result.loggedOut) {
        router.push("/login?next=%2Faccount%3Ftab%3Ddetails");
        return;
      }
      if (result.retryAfterSeconds) {
        setStatus({ tone: "warning", message: waitMessage(result.retryAfterSeconds) });
        return;
      }
      const fieldErrors = Object.entries(result.fieldErrors ?? {});
      for (const [field, message] of fieldErrors) {
        setError(field as keyof SetPasswordInput, { message });
      }
      if (fieldErrors.length === 0) setStatus({ tone: "error", message: result.message });
    });
  });

  return (
    <form aria-busy={pending} className="space-y-5" method="post" noValidate onSubmit={submit}>
      {/* Lets password managers save the new password against the right account. */}
      <input autoComplete="username" hidden readOnly type="email" value={email} />
      <div className="grid gap-5 sm:grid-cols-2">
        {hasPassword ? (
          <PasswordField
            autoComplete="current-password"
            error={errors.currentPassword?.message}
            id="password-current"
            label="Current password"
            {...register("currentPassword")}
          />
        ) : null}
        <PasswordField
          autoComplete="new-password"
          error={errors.newPassword?.message}
          hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}
          id="password-new"
          label={hasPassword ? "New password" : "Choose a password"}
          {...register("newPassword")}
        />
      </div>
      {status ? <FormAlert tone={status.tone}>{status.message}</FormAlert> : null}
      <div className="sm:max-w-56">
        <SubmitButton pending={pending} pendingLabel="Saving…">
          {hasPassword ? "Change password" : "Set password"}
        </SubmitButton>
      </div>
    </form>
  );
}
