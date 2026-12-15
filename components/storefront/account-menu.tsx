"use client";

import Link from "next/link";
import { useTransition } from "react";
import {
  LayoutDashboard,
  Loader2,
  LogOut,
  ShoppingBag,
  UserRound,
  UserRoundCheck,
} from "lucide-react";
import { logOut } from "@/actions/customer-auth";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuLinkItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/** Same look as the other header icon buttons. */
const iconButtonClass =
  "text-brand-foreground hover-fine:hover:text-gold-light focus-visible:outline-gold-light duration-interaction hover-fine:hover:bg-brand-foreground/10 data-popup-open:bg-brand-foreground/10 data-popup-open:text-gold-light inline-flex size-11 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2";

const itemClass = "min-h-11 gap-2.5 px-2.5 text-sm";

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
 * Header account control. Logged out: a link to /login. Logged in: a menu
 * with My account, Orders and Log out. `undefined` means "not known yet"
 * (the header is still streaming in) and shows a plain account link.
 */
export function AccountMenu({ account }: { account: HeaderAccount | undefined }) {
  const [pending, startTransition] = useTransition();

  if (!account) {
    return (
      <Link
        aria-label={account === null ? "Log in" : "My account"}
        className={iconButtonClass}
        href={account === null ? "/login" : "/account"}
      >
        <UserRound aria-hidden="true" className="size-5" />
      </Link>
    );
  }

  const firstName = firstNameOf(account.name);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label="Account menu" className={iconButtonClass}>
        <UserRoundCheck aria-hidden="true" className="size-5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 p-1.5" sideOffset={8}>
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2.5 py-2">
            <span className="text-muted-foreground block text-xs font-medium">
              Logged in as
            </span>
            <span className="text-foreground block truncate text-sm font-semibold">
              {firstName}
            </span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLinkItem
          className={itemClass}
          render={<Link href="/account?tab=details" />}
        >
          <UserRound aria-hidden="true" />
          My account
        </DropdownMenuLinkItem>
        <DropdownMenuLinkItem className={itemClass} render={<Link href="/account" />}>
          <ShoppingBag aria-hidden="true" />
          Orders
        </DropdownMenuLinkItem>
        {account.showAdminLink ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLinkItem
              className={`${itemClass} text-gold-text dark:text-gold-light font-semibold`}
              render={<Link href="/admin" />}
            >
              <LayoutDashboard aria-hidden="true" />
              Go to admin
            </DropdownMenuLinkItem>
          </>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className={itemClass}
          closeOnClick={false}
          disabled={pending}
          onClick={() => startTransition(() => logOut())}
        >
          {pending ? (
            <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
          ) : (
            <LogOut aria-hidden="true" />
          )}
          {pending ? "Logging out…" : "Log out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
