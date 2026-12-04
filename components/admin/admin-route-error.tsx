"use client";

import Link from "next/link";
import { CircleAlert, RefreshCw } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";

/**
 * Error state for one admin page, shown inside the admin layout so the
 * sidebar and header stay usable. Nothing about the error is shown: it may
 * hold private details. Saved data is never lost by retrying.
 */
export function AdminRouteError({
  what,
  retry,
  backHref = "/admin",
  backLabel = "Back to dashboard",
}: {
  /** What failed to load, e.g. "the orders". */
  what: string;
  retry: () => void;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <div
      className="bg-card shadow-card mx-auto max-w-lg rounded-[12px] border p-6 text-center sm:p-8"
      role="alert"
    >
      <span className="bg-destructive/10 text-destructive mx-auto inline-flex size-12 items-center justify-center rounded-[12px]">
        <CircleAlert aria-hidden="true" className="size-5" />
      </span>
      <h1 className="mt-4 text-xl font-semibold text-balance">
        We couldn’t load {what}
      </h1>
      <p className="text-muted-foreground mx-auto mt-2 max-w-sm text-sm leading-6">
        Please try again. Your saved changes are safe. If it keeps happening,
        come back in a few minutes.
      </p>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
        <Button className="min-h-11" onClick={retry} type="button">
          <RefreshCw aria-hidden="true" data-icon="inline-start" />
          Try again
        </Button>
        <Link
          className={buttonVariants({ className: "min-h-11", variant: "outline" })}
          href={backHref}
        >
          {backLabel}
        </Link>
      </div>
    </div>
  );
}
