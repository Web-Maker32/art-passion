"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { useState, useTransition } from "react";
import {
  CircleUserRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Moon,
  Search,
  ShoppingBag,
  Sun,
  UserRound,
} from "lucide-react";
import { logOut } from "@/actions/customer-auth";
import { Button } from "@/components/ui/button";
import { AccountAvatar } from "@/components/storefront/account-avatar";
import {
  firstNameOf,
  type HeaderAccount,
} from "@/components/storefront/account-menu";
import {
  isNavigationLinkActive,
  navigationLinks,
} from "@/components/storefront/navigation-links";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

/** A row in the menu: 48px tall, gold text and a light tint on hover. */
const rowClass =
  "text-brand-foreground hover-fine:hover:text-gold-light focus-visible:outline-gold-light duration-interaction hover-fine:hover:bg-brand-foreground/10 flex min-h-12 items-center gap-3 rounded-xl px-4 text-base font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2";

const authButtonClass =
  "press focus-visible:outline-gold-light inline-flex min-h-11 items-center justify-center rounded-full px-3 text-sm font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2";

export function MobileNav({
  account,
}: {
  /** null when logged out; undefined while the header is still loading. */
  account?: HeaderAccount;
}) {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const [open, setOpen] = useState(false);
  // Plain links (not a close button) so screen readers hear them as links.
  const close = () => setOpen(false);
  const [loggingOut, startLogOut] = useTransition();

  // Close the menu once logging in or out has gone through.
  const loggedIn = Boolean(account);
  const [wasLoggedIn, setWasLoggedIn] = useState(loggedIn);
  if (wasLoggedIn !== loggedIn) {
    setWasLoggedIn(loggedIn);
    setOpen(false);
  }

  return (
    <Sheet onOpenChange={setOpen} open={open}>
      <SheetTrigger
        render={
          <Button
            aria-label="Open navigation menu"
            className="text-brand-foreground hover-fine:hover:text-gold-light focus-visible:ring-gold-light hover-fine:hover:bg-brand-foreground/10"
            size="icon"
            variant="ghost"
          />
        }
      >
        <Menu aria-hidden="true" />
      </SheetTrigger>
      <SheetContent
        aria-label="Main navigation"
        className="border-gold/50 bg-header-teal text-brand-foreground w-[86vw] max-w-sm"
      >
        {/* pr-16 keeps the title clear of the 44px close button (top-3 right-3,
            so it ends 56px from the edge); at 320px the title wraps instead. */}
        <SheetHeader className="pr-16 pb-2">
          <SheetTitle className="font-brand-display text-gold-light text-2xl leading-tight font-semibold text-balance">
            Explore Art Passion
          </SheetTitle>
        </SheetHeader>
        <nav
          aria-label="Mobile navigation"
          className="flex flex-col gap-1 overflow-y-auto px-3"
        >
          <Link className={rowClass} href="/search" onClick={close}>
            <Search aria-hidden="true" className="size-5" />
            Search products
          </Link>

          {account === null ? (
            <div className="grid grid-cols-2 gap-3 px-1 pt-2 pb-3">
              <Link
                className={`${authButtonClass} bg-brand text-brand-foreground ring-brand-foreground/20 hover-fine:hover:bg-teal-600 active:bg-teal-800 ring-1 ring-inset`}
                href="/login"
                onClick={close}
              >
                <CircleUserRound aria-hidden="true" className="mr-2 size-5" />
                Log in
              </Link>
              <Link
                className={`${authButtonClass} border-gold text-gold-light hover-fine:hover:bg-gold/10 active:bg-gold/15 border`}
                href="/signup"
                onClick={close}
              >
                Sign up
              </Link>
            </div>
          ) : null}

          {account ? (
            <section
              aria-label="Your account"
              className="border-brand-foreground/10 bg-brand-foreground/5 my-2 rounded-2xl border p-1.5"
            >
              <div className="flex min-w-0 items-center gap-3 px-3 pt-2 pb-1">
                <AccountAvatar className="size-8 text-sm" name={firstNameOf(account.name)} />
                <p className="font-heading text-gold-light min-w-0 truncate text-lg font-semibold">
                  Hi, {firstNameOf(account.name)}
                </p>
              </div>
              <Link className={rowClass} href="/account?tab=details" onClick={close}>
                <UserRound aria-hidden="true" className="size-5" />
                My account
              </Link>
              <Link className={rowClass} href="/account" onClick={close}>
                <ShoppingBag aria-hidden="true" className="size-5" />
                My orders
              </Link>
              {/* Shown only when the server decided this is the owner's account. */}
              {account.showAdminLink ? (
                <Link
                  className={`${rowClass} text-gold-light font-semibold`}
                  href="/admin"
                  onClick={close}
                >
                  <LayoutDashboard aria-hidden="true" className="size-5" />
                  Go to admin
                </Link>
              ) : null}
              <button
                className={`${rowClass} w-full disabled:opacity-70`}
                disabled={loggingOut}
                onClick={() => startLogOut(() => logOut())}
                type="button"
              >
                {loggingOut ? (
                  <Loader2
                    aria-hidden="true"
                    className="size-5 animate-spin motion-reduce:animate-none"
                  />
                ) : (
                  <LogOut aria-hidden="true" className="size-5" />
                )}
                {loggingOut ? "Logging out…" : "Log out"}
              </button>
            </section>
          ) : null}

          {navigationLinks.map(({ href, label }) => {
            const active = isNavigationLinkActive(href, pathname);
            return (
              <Link
                aria-current={active ? "page" : undefined}
                className={`focus-visible:outline-gold-light duration-interaction flex min-h-12 items-center rounded-xl px-4 text-base font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${
                  active
                    ? "text-gold-light bg-brand-foreground/10"
                    : "text-brand-foreground hover-fine:hover:text-gold-light hover-fine:hover:bg-brand-foreground/10"
                }`}
                href={href}
                key={label}
                onClick={close}
              >
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="border-brand-foreground/10 mt-auto flex items-center justify-between border-t px-4 py-4">
          <span className="text-brand-foreground/85 text-sm font-medium">
            Theme
          </span>
          <button
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            className="text-brand-foreground hover-fine:hover:text-gold-light focus-visible:outline-gold-light duration-interaction hover-fine:hover:bg-brand-foreground/10 inline-flex size-11 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
            onClick={() => setTheme(isDark ? "light" : "dark")}
            type="button"
          >
            {isDark ? (
              <Sun aria-hidden="true" className="size-5" />
            ) : (
              <Moon aria-hidden="true" className="size-5" />
            )}
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
