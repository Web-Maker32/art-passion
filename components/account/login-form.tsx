"use client";

import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { logIn } from "@/actions/customer-auth";
import {
  AuthField,
  FormAlert,
  PasswordField,
  SubmitButton,
} from "@/components/account/auth-fields";
import { useAuthSubmit } from "@/components/account/use-auth-submit";
import { logInSchema, type LogInInput } from "@/lib/customer-schema";

export function LoginForm({
  next,
  showForgotLink,
}: {
  next: string;
  /** False while the shop cannot email customers a reset link. */
  showForgotLink: boolean;
}) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<LogInInput>({
    mode: "onTouched",
    resolver: zodResolver(logInSchema),
    defaultValues: { email: "", password: "" },
  });
  const { pending, alert, run } = useAuthSubmit(setError);

  return (
    <form
      aria-busy={pending}
      className="space-y-5"
      method="post"
      noValidate
      onSubmit={handleSubmit((values) => run(() => logIn(values, next)))}
    >
      <AuthField
        autoCapitalize="none"
        autoComplete="email"
        error={errors.email?.message}
        id="login-email"
        inputMode="email"
        label="Email"
        spellCheck={false}
        type="email"
        {...register("email")}
      />
      <PasswordField
        autoComplete="current-password"
        error={errors.password?.message}
        id="login-password"
        label="Password"
        labelAside={
          showForgotLink ? (
            <Link
              className="text-brand dark:text-gold-light hover-fine:hover:underline focus-visible:outline-ring rounded-sm text-sm font-medium underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
              href="/forgot-password"
            >
              Forgot password?
            </Link>
          ) : undefined
        }
        {...register("password")}
      />
      {alert ? <FormAlert tone={alert.tone}>{alert.message}</FormAlert> : null}
      <SubmitButton pending={pending} pendingLabel="Logging in…">
        Log in
      </SubmitButton>
    </form>
  );
}
