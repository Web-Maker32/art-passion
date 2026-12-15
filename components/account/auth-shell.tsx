import type { ReactNode } from "react";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { Card, CardContent, CardFooter } from "@/components/ui/card";

/**
 * Centred card for login, sign up and password pages: logo, title, a short
 * welcome line, the form, and links to the other auth pages underneath.
 */
export function AuthShell({
  title,
  welcome,
  children,
  footer,
}: {
  title: string;
  welcome: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section className="relative isolate flex w-full justify-center px-4 py-10 sm:py-16">
      {/* A soft teal-to-gold wash behind the card, from theme tokens. */}
      <div
        aria-hidden="true"
        className="from-brand/10 via-background to-gold/10 dark:from-brand/25 dark:via-background dark:to-gold/5 absolute inset-0 -z-10 bg-gradient-to-b"
      />
      <Card className="shadow-card ring-border w-full max-w-md gap-0 rounded-2xl py-0">
        <CardContent className="px-5 pt-7 pb-6 sm:px-8 sm:pt-9 sm:pb-8">
          <div className="flex flex-col items-center text-center">
            <Link
              aria-label="Art Passion home"
              className="focus-visible:outline-ring rounded-full focus-visible:outline-2 focus-visible:outline-offset-2"
              href="/"
            >
              <Logo priority size={64} variant="badge" />
            </Link>
            <h1 className="font-heading text-foreground mt-4 text-2xl font-bold text-balance sm:text-[1.75rem]">
              {title}
            </h1>
            <p className="text-muted-foreground mt-2 text-sm leading-6 text-pretty">
              {welcome}
            </p>
          </div>
          <div className="mt-7">{children}</div>
        </CardContent>
        {footer ? (
          <CardFooter className="bg-muted/40 justify-center rounded-b-2xl px-5 py-4 text-center text-sm sm:px-8">
            <div className="flex w-full flex-col items-center gap-1">{footer}</div>
          </CardFooter>
        ) : null}
      </Card>
    </section>
  );
}

/** A footer link with a 44px touch target and the gold focus ring. */
export function AuthLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      className="text-brand dark:text-gold-light hover-fine:hover:underline focus-visible:outline-ring inline-flex min-h-11 items-center rounded-sm font-semibold underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
      href={href}
    >
      {children}
    </Link>
  );
}
