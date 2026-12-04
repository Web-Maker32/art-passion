"use client";

import { useEffect, useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { CircleAlert, Clock, Eye, EyeOff, Loader2 } from "lucide-react";
import { adminLogin } from "@/actions/admin-login";
import { adminLoginSchema } from "@/lib/admin-order-status";
import { AdminInput } from "@/components/admin/admin-controls";
import { Label } from "@/components/ui/label";

/** Large sign-in fields: 48px tall everywhere, 16px text so phones don't zoom. */
const fieldClass = "h-12 text-base sm:h-12";

const errorTextClass = "text-destructive flex items-start gap-1.5 text-sm";

type AdminLoginFormValues = z.infer<typeof adminLoginSchema>;

/** "Too many sign-in attempts. Try again in N minutes." (rounded up). */
export function lockoutMessage(seconds: number): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return `Too many sign-in attempts. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
}

/** "1:05" for the countdown on the button. */
export function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

export function AdminLoginForm() {
  const [isPending, startTransition] = useTransition();
  const [showPassword, setShowPassword] = useState(false);
  // Seconds left in a lockout reported by the server, or null when not locked.
  const [retryAfter, setRetryAfter] = useState<number | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<AdminLoginFormValues>({
    // Field errors appear only after a submit attempt or after leaving a
    // field, never on first load; once shown they update as you type.
    mode: "onTouched",
    resolver: zodResolver(adminLoginSchema),
    defaultValues: { email: "", password: "" },
  });

  const locked = retryAfter !== null && retryAfter > 0;

  // Count the lockout down once per second. This only changes what is shown;
  // the server still enforces the limit.
  useEffect(() => {
    if (retryAfter === null || retryAfter <= 0) return;
    const timer = setTimeout(() => {
      if (retryAfter <= 1) {
        // Lockout over: the notice goes and Sign in is enabled again.
        setRetryAfter(null);
        clearErrors("root");
      } else {
        setRetryAfter(retryAfter - 1);
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [retryAfter, clearErrors]);

  // handleSubmit runs the same schema the server uses first, so empty or
  // invalid input never reaches the server action and never uses up one of
  // the rate-limited attempts.
  const submit = handleSubmit((values) => {
    // The button is disabled while signing in or locked out; this also stops
    // an Enter press from sending the form in those states.
    if (isPending || locked) return;
    clearErrors();
    startTransition(async () => {
      try {
        const result = await adminLogin(values);
        // On success the server action redirects, so `result` may be undefined.
        if (!result || result.success) return;

        if (result.retryAfterSeconds) {
          // One merged lockout notice, built from the wait the server sent.
          setRetryAfter(result.retryAfterSeconds);
          setError("root", { message: lockoutMessage(result.retryAfterSeconds) });
          return;
        }
        for (const [field, message] of Object.entries(
          result.fieldErrors ?? {},
        )) {
          setError(field as keyof AdminLoginFormValues, { message });
        }
        setError("root", { message: result.message });
      } catch (error) {
        // A successful sign-in rejects with a redirect that Next.js must handle.
        unstable_rethrow(error);
        console.error("Admin sign-in failed.", error);
        setError("root", { message: "Invalid email or password." });
      }
    });
  });

  const rootMessage = locked ? lockoutMessage(retryAfter) : errors.root?.message;

  return (
    <form
      aria-busy={isPending}
      className="space-y-5"
      method="post"
      noValidate
      onSubmit={submit}
    >
      <div className="space-y-2">
        <Label className="text-sm font-medium" htmlFor="admin-email">
          Email
        </Label>
        <AdminInput
          autoCapitalize="none"
          autoComplete="username"
          autoFocus
          className={fieldClass}
          id="admin-email"
          inputMode="email"
          spellCheck={false}
          type="email"
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errors.email ? "admin-email-error" : undefined}
          {...register("email")}
        />
        {errors.email && (
          <p aria-live="polite" className={errorTextClass} id="admin-email-error">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>{errors.email.message}</span>
          </p>
        )}
      </div>

      <div className="space-y-2">
        <Label className="text-sm font-medium" htmlFor="admin-password">
          Password
        </Label>
        <div className="relative">
          <AdminInput
            autoComplete="current-password"
            id="admin-password"
            type={showPassword ? "text" : "password"}
            className={`${fieldClass} pr-12`}
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={
              errors.password ? "admin-password-error" : undefined
            }
            {...register("password")}
          />
          <button
            type="button"
            onClick={() => setShowPassword((shown) => !shown)}
            // Keep focus moves to this button from counting as "left the
            // password field" before the owner has typed anything.
            onMouseDown={(event) => event.preventDefault()}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            className="text-muted-foreground hover-fine:hover:text-foreground focus-visible:outline-ring absolute inset-y-0 right-0 inline-flex w-12 items-center justify-center rounded-[8px] transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 motion-reduce:transition-none"
          >
            {showPassword ? (
              <EyeOff aria-hidden="true" className="size-5" />
            ) : (
              <Eye aria-hidden="true" className="size-5" />
            )}
          </button>
        </div>
        {errors.password && (
          <p
            aria-live="polite"
            className={errorTextClass}
            id="admin-password-error"
          >
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>{errors.password.message}</span>
          </p>
        )}
      </div>

      {rootMessage && (
        <div
          className={
            locked
              ? // "Too many attempts": a calm warning, not a red error.
                "border-warning/60 bg-warning/15 text-foreground flex items-start gap-3 rounded-[8px] border p-4 text-sm leading-6 font-medium"
              : "border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-3 rounded-[8px] border p-4 text-sm leading-6"
          }
          data-tone={locked ? "warning" : "error"}
          role="alert"
        >
          {locked ? (
            <Clock
              aria-hidden="true"
              className="text-gold-text dark:text-gold-light mt-0.5 size-5 shrink-0"
            />
          ) : (
            <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          )}
          <p>{rootMessage}</p>
        </div>
      )}

      <button
        className="bg-gold text-accent-foreground hover-fine:hover:bg-gold-light press inline-flex h-12 w-full items-center justify-center gap-2 rounded-[8px] text-base font-semibold shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-80 motion-reduce:transition-none"
        disabled={isPending || locked}
        type="submit"
      >
        {isPending && (
          <Loader2
            aria-hidden="true"
            className="size-5 animate-spin motion-reduce:animate-none"
          />
        )}
        {locked && <Clock aria-hidden="true" className="size-5" />}
        {isPending ? (
          "Signing in…"
        ) : locked ? (
          <span>
            Try again in{" "}
            <span className="tabular-nums">{formatCountdown(retryAfter)}</span>
          </span>
        ) : (
          "Sign in"
        )}
      </button>
    </form>
  );
}
