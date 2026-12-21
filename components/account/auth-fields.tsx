"use client";

import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { CircleAlert, CircleCheck, Clock, Eye, EyeOff, Loader2 } from "lucide-react";
import { cn } from "cn";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** 48px tall, 16px text so phones do not zoom into the field. */
const fieldClass = "h-12 rounded-lg px-3.5 text-base md:text-base";

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p
      aria-live="polite"
      className="text-destructive flex items-start gap-1.5 text-sm"
      id={id}
    >
      <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>{message}</span>
    </p>
  );
}

type InputProps = Omit<ComponentProps<"input">, "id">;

/**
 * The `id` prop is a readable prefix; useId() makes it unique, because Next
 * keeps recently visited pages in the DOM (hidden), so two copies of the same
 * form (e.g. /login?next=a and /login?next=b) can be in the document at once.
 */
function useFieldId(prefix: string) {
  return `${prefix}-${useId()}`;
}

export function AuthField({
  id: idPrefix,
  label,
  error,
  hint,
  labelAside,
  ...inputProps
}: InputProps & {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  /** Shown at the right of the label, e.g. a "Forgot password?" link. */
  labelAside?: ReactNode;
}) {
  const id = useFieldId(idPrefix);
  const describedBy =
    [hint ? `${id}-hint` : null, error ? `${id}-error` : null]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <Label className="text-sm font-medium" htmlFor={id}>
          {label}
        </Label>
        {labelAside}
      </div>
      <Input
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
        className={fieldClass}
        id={id}
        {...inputProps}
      />
      {hint && !error ? (
        <p className="text-muted-foreground text-xs" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

export function PasswordField({
  id: idPrefix,
  label,
  error,
  hint,
  labelAside,
  ...inputProps
}: InputProps & {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  labelAside?: ReactNode;
}) {
  const id = useFieldId(idPrefix);
  const [shown, setShown] = useState(false);
  const describedBy =
    [hint ? `${id}-hint` : null, error ? `${id}-error` : null]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <Label className="text-sm font-medium" htmlFor={id}>
          {label}
        </Label>
        {labelAside}
      </div>
      <div className="relative">
        <Input
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          className={cn(fieldClass, "pr-12")}
          id={id}
          type={shown ? "text" : "password"}
          {...inputProps}
        />
        <button
          aria-label={shown ? "Hide password" : "Show password"}
          aria-pressed={shown}
          className="text-muted-foreground hover-fine:hover:text-foreground focus-visible:outline-ring absolute inset-y-0 right-0 inline-flex w-12 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 motion-reduce:transition-none"
          onClick={() => setShown((value) => !value)}
          // Clicking the eye must not count as leaving the field.
          onMouseDown={(event) => event.preventDefault()}
          type="button"
        >
          {shown ? (
            <EyeOff aria-hidden="true" className="size-5" />
          ) : (
            <Eye aria-hidden="true" className="size-5" />
          )}
        </button>
      </div>
      {hint && !error ? (
        <p className="text-muted-foreground text-xs" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

export function FormAlert({
  tone,
  children,
}: {
  tone: "error" | "warning" | "success";
  children: ReactNode;
}) {
  const Icon = tone === "success" ? CircleCheck : tone === "warning" ? Clock : CircleAlert;
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-xl border p-4 text-sm leading-6",
        tone === "error" &&
          "border-destructive/30 bg-destructive/10 text-destructive",
        tone === "warning" && "border-warning/60 bg-warning/15 text-foreground",
        tone === "success" && "border-success/30 bg-success/10 text-foreground",
      )}
      data-tone={tone}
      role={tone === "success" ? "status" : "alert"}
    >
      <Icon
        aria-hidden="true"
        className={cn(
          "mt-0.5 size-5 shrink-0",
          tone === "warning" && "text-gold-text dark:text-gold-light",
          tone === "success" && "text-success",
        )}
      />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Full-width primary button with a spinner and busy label while pending. */
export function SubmitButton({
  pending,
  disabled,
  pendingLabel,
  children,
}: {
  pending: boolean;
  disabled?: boolean;
  pendingLabel: string;
  children: ReactNode;
}) {
  return (
    <button
      aria-disabled={pending || disabled ? true : undefined}
      className="bg-brand text-brand-foreground hover-fine:hover:bg-brand-hover dark:bg-gold dark:text-header-teal dark:hover-fine:hover:bg-gold-light focus-visible:outline-ring lift-sm press inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg text-base font-semibold shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-80 motion-reduce:transition-none"
      disabled={pending || disabled}
      type="submit"
    >
      {pending ? (
        <Loader2
          aria-hidden="true"
          className="size-5 animate-spin motion-reduce:animate-none"
        />
      ) : null}
      {pending ? pendingLabel : children}
    </button>
  );
}

/** "Try again in N minutes." (rounded up). */
export function waitMessage(seconds: number): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return `Too many attempts. Please try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
}
