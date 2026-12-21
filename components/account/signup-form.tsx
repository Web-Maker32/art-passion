"use client";

import { useId } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { signUp } from "@/actions/customer-auth";
import {
  AuthField,
  FormAlert,
  PasswordField,
  SubmitButton,
} from "@/components/account/auth-fields";
import { useAuthSubmit } from "@/components/account/use-auth-submit";
import {
  PASSWORD_MIN_LENGTH,
  signUpSchema,
  type SignUpInput,
} from "@/lib/customer-schema";

export function SignUpForm({ next }: { next: string }) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<SignUpInput>({
    mode: "onTouched",
    resolver: zodResolver(signUpSchema),
    defaultValues: { name: "", email: "", password: "", honeypot: "" },
  });
  const { pending, alert, run } = useAuthSubmit(setError);
  const honeypotId = `signup-website-${useId()}`;

  return (
    <form
      aria-busy={pending}
      className="space-y-5"
      method="post"
      noValidate
      onSubmit={handleSubmit((values) => run(() => signUp(values, next)))}
    >
      <div aria-hidden="true" className="absolute -left-[10000px] size-px overflow-hidden">
        <label htmlFor={honeypotId}>Website</label>
        <input autoComplete="off" id={honeypotId} tabIndex={-1} {...register("honeypot")} />
      </div>
      <AuthField
        autoComplete="name"
        error={errors.name?.message}
        id="signup-name"
        label="Your name"
        {...register("name")}
      />
      <AuthField
        autoCapitalize="none"
        autoComplete="email"
        error={errors.email?.message}
        id="signup-email"
        inputMode="email"
        label="Email"
        spellCheck={false}
        type="email"
        {...register("email")}
      />
      <PasswordField
        autoComplete="new-password"
        error={errors.password?.message}
        hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}
        id="signup-password"
        label="Password"
        {...register("password")}
      />
      {alert ? <FormAlert tone={alert.tone}>{alert.message}</FormAlert> : null}
      <SubmitButton pending={pending} pendingLabel="Creating your account…">
        Create account
      </SubmitButton>
    </form>
  );
}
