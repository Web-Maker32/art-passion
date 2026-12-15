"use client";

import { useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { waitMessage } from "@/components/account/auth-fields";
import type { CustomerAuthResult } from "@/actions/customer-auth";

export type AuthAlert = { tone: "error" | "warning"; message: string } | null;

/**
 * Runs a customer auth action: shows field errors inline, a form-level
 * message above the button, and a calm notice when rate limited. On success
 * the action usually redirects, which Next.js handles.
 */
export function useAuthSubmit<Values extends FieldValues>(
  setError: UseFormSetError<Values>,
) {
  const [pending, startTransition] = useTransition();
  const [alert, setAlert] = useState<AuthAlert>(null);

  function run(
    action: () => Promise<CustomerAuthResult | undefined>,
    onSuccess?: () => void,
  ) {
    if (pending) return;
    setAlert(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (!result || result.success) {
          onSuccess?.();
          return;
        }
        if (result.retryAfterSeconds) {
          setAlert({ tone: "warning", message: waitMessage(result.retryAfterSeconds) });
          return;
        }
        const fieldErrors = Object.entries(result.fieldErrors ?? {});
        for (const [field, message] of fieldErrors) {
          setError(field as Path<Values>, { message });
        }
        // Field errors already say what to fix; only show a banner otherwise.
        if (fieldErrors.length === 0) {
          setAlert({ tone: "error", message: result.message });
        }
      } catch (error) {
        unstable_rethrow(error);
        setAlert({ tone: "error", message: "Something went wrong. Please try again." });
      }
    });
  }

  return { pending, alert, run };
}
