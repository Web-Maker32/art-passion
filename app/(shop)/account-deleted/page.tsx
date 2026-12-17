import type { Metadata } from "next";
import Link from "next/link";
import { FormAlert } from "@/components/account/auth-fields";
import { AuthLink, AuthShell } from "@/components/account/auth-shell";

export const metadata: Metadata = {
  title: "Account deleted",
  robots: { index: false, follow: false },
};

/** Where a customer lands after deleting their account (they are logged out). */
export default function AccountDeletedPage() {
  return (
    <AuthShell
      footer={
        <p className="text-muted-foreground">
          Changed your mind? <AuthLink href="/signup">Create a new account</AuthLink>
        </p>
      }
      title="Your account was deleted"
      welcome="Thank you for shopping with Art Passion."
    >
      <FormAlert tone="success">
        Your account and saved details are gone and you have been logged out.
        We keep order records for 6 months. You can still check an order on
        Track order and shop as a guest.
      </FormAlert>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Link
          className="bg-brand text-brand-foreground hover-fine:hover:bg-brand-hover dark:bg-gold dark:text-header-teal dark:hover-fine:hover:bg-gold-light focus-visible:outline-ring lift-sm press inline-flex h-12 items-center sm:flex-1 justify-center rounded-lg text-base font-semibold shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none"
          href="/products"
        >
          Continue shopping
        </Link>
        <Link
          className="border-border bg-background hover-fine:hover:bg-muted focus-visible:outline-ring inline-flex h-12 items-center sm:flex-1 justify-center rounded-lg border text-base font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none"
          href="/track-order"
        >
          Track an order
        </Link>
      </div>
    </AuthShell>
  );
}
