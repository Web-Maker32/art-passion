import Link from "next/link";
import { CircleUserRound } from "lucide-react";
import { AccountAvatar } from "@/components/storefront/account-avatar";

/** Same look as the other header icon buttons. */
const iconButtonClass =
  "text-brand-foreground hover-fine:hover:text-gold-light focus-visible:outline-gold-light duration-interaction hover-fine:hover:bg-brand-foreground/10 inline-flex size-11 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2";

/**
 * The logged-in customer as the header needs it. `showAdminLink` is decided on
 * the server (lib/customer-admin-link.ts); it only shows a shortcut, /admin
 * still asks for the admin login.
 */
export type HeaderAccount = { name: string; showAdminLink?: boolean } | null;

/** "Ayesha Khan" → "Ayesha". Falls back to the full name if it is blank. */
export function firstNameOf(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

/**
 * Header account link. Logged out: a person icon linking to /login. Logged
 * in: the customer's initial in a round avatar, linking to /account (log out
 * and the admin shortcut live there and in the mobile menu). `undefined`
 * means "not known yet" (the header is still streaming in) and shows the
 * icon linking to /account, which sends logged-out visitors to log in.
 */
export function AccountLink({ account }: { account: HeaderAccount | undefined }) {
  if (account) {
    return (
      <Link aria-label="My account" className={iconButtonClass} href="/account">
        <AccountAvatar name={firstNameOf(account.name)} />
      </Link>
    );
  }
  return (
    <Link
      aria-label={account === null ? "Log in" : "My account"}
      className={iconButtonClass}
      href={account === null ? "/login" : "/account"}
    >
      <CircleUserRound aria-hidden="true" className="size-5" />
    </Link>
  );
}
