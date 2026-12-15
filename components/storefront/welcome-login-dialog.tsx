"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { cn } from "cn";
import { GoogleSignInButton } from "@/components/account/google-sign-in";
import { Logo } from "@/components/logo";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { siteConfig } from "@/lib/site-config";

export const WELCOME_STORAGE_KEY = "art-passion:welcome-hidden-until";
export const WELCOME_DELAY_MS = 2000;
export const WELCOME_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Pages where the popup would get in the way: the auth pages themselves,
 * checkout and the order confirmation that follows it, the account area
 * (logged-out visitors are sent to /login from there) and the admin.
 */
const QUIET_PREFIXES = [
  "/admin",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/checkout",
  "/order",
  "/account",
];

export function isQuietPath(pathname: string): boolean {
  return QUIET_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * True while the visitor has dismissed the popup in the last 7 days. If
 * storage cannot be read (some private modes), it counts as dismissed, so
 * the popup never nags on every page.
 */
export function isWelcomeSnoozed(now = Date.now()): boolean {
  try {
    const until = Number(window.localStorage.getItem(WELCOME_STORAGE_KEY));
    return Number.isFinite(until) && until > now;
  } catch {
    return true;
  }
}

export function snoozeWelcome(now = Date.now()): void {
  try {
    window.localStorage.setItem(WELCOME_STORAGE_KEY, String(now + WELCOME_SNOOZE_MS));
  } catch {
    // Storage blocked: nothing to remember it in.
  }
}

function loginHref(base: "/login" | "/signup", pathname: string): string {
  return pathname === "/" ? base : `${base}?next=${encodeURIComponent(pathname)}`;
}

const actionClass =
  "press focus-visible:outline-ring duration-interaction inline-flex h-12 w-full items-center justify-center rounded-full px-5 text-[15px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none";

/**
 * A welcome popup for logged-out visitors, shown 2 seconds after they land.
 * On phones it rises as a bottom sheet; from 768px it is a centred card with
 * a teal-to-gold brand panel on the left. Closing it any way (X, Escape,
 * tapping outside, "Continue as guest") or choosing an action hides it for
 * 7 days.
 */
export function WelcomeLoginDialog({
  loggedOut,
  googleEnabled = false,
}: {
  loggedOut: boolean;
  /** Show "Continue with Google" (only when Google login is configured). */
  googleEnabled?: boolean;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const popupRef = useRef<HTMLDivElement>(null);
  const eligible = loggedOut && !isQuietPath(pathname);

  useEffect(() => {
    if (!eligible) return;
    const timer = window.setTimeout(() => {
      if (!isWelcomeSnoozed()) setOpen(true);
    }, WELCOME_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [eligible]);

  const dismiss = () => {
    snoozeWelcome();
    setOpen(false);
  };

  return (
    <Dialog
      onOpenChange={(next) => (next ? setOpen(true) : dismiss())}
      open={open && eligible}
    >
      <DialogContent
        // It opens on its own, so focus the card rather than ringing "Log in";
        // Tab still goes to Log in first.
        initialFocus={popupRef}
        ref={popupRef}
        showCloseButton={false}
        overlayClassName="bg-black/35 duration-300 supports-backdrop-filter:backdrop-blur-xs motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none"
        className={cn(
          "bg-card text-card-foreground ring-gold/30 gap-0 overflow-hidden p-0 shadow-[0_24px_70px_-12px_rgb(0_0_0/0.45)] duration-300 ease-(--motion-easing)",
          // Phone: a bottom sheet that slides up.
          "max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:max-h-[92dvh] max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:overflow-y-auto max-sm:rounded-t-2xl max-sm:rounded-b-none max-sm:pb-[env(safe-area-inset-bottom)]",
          "max-sm:data-open:zoom-in-100 max-sm:data-open:slide-in-from-bottom-12 max-sm:data-closed:zoom-out-100 max-sm:data-closed:slide-out-to-bottom-12",
          // Tablet: centred card. Desktop: split layout.
          "sm:max-w-md sm:rounded-2xl md:max-w-[46rem] md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]",
          "motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none",
        )}
      >
        <BrandPanel />
        <div className="flex flex-col px-6 pt-6 pb-5 text-center sm:px-8 md:justify-center md:px-10 md:pt-12 md:pb-8 md:text-left">
          <DialogTitle className="font-heading text-foreground text-[1.75rem] leading-tight font-semibold text-balance md:text-[2rem]">
            Welcome to Art Passion
          </DialogTitle>
          <DialogDescription className="text-muted-foreground mt-2.5 text-[15px] leading-6 text-pretty">
            Save your details, track orders and check out faster.
          </DialogDescription>
          <div className="mt-7 flex flex-col gap-3">
            <Link
              className={`${actionClass} bg-gold text-header-teal hover-fine:hover:bg-gold-light lift-sm shadow-[0_6px_18px_-6px_color-mix(in_oklch,var(--gold)_70%,transparent)]`}
              href={loginHref("/login", pathname)}
              onClick={dismiss}
            >
              Log in
            </Link>
            <Link
              className={`${actionClass} border-brand text-brand hover-fine:hover:bg-brand/8 active:bg-brand/12 dark:border-teal-300 dark:text-teal-200 dark:hover-fine:hover:bg-teal-300/10 border-2`}
              href={loginHref("/signup", pathname)}
              onClick={dismiss}
            >
              Create account
            </Link>
            {googleEnabled ? (
              <GoogleSignInButton next={pathname} onClick={dismiss} />
            ) : null}
          </div>
          <DialogClose className="text-muted-foreground hover-fine:hover:text-foreground focus-visible:outline-ring mx-auto mt-3 inline-flex min-h-11 items-center rounded-md px-3 text-xs font-medium underline-offset-4 hover-fine:hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 md:mt-4">
            Continue as guest
          </DialogClose>
        </div>
        {/* Last in the tab order. Light on the teal band on phones, muted on
            the card side from 768px. */}
        <DialogClose
          aria-label="Close"
          className="focus-visible:outline-ring hover-fine:hover:bg-white/15 md:text-muted-foreground md:hover-fine:hover:bg-muted md:hover-fine:hover:text-foreground duration-interaction absolute top-3 right-3 z-10 inline-flex size-11 items-center justify-center rounded-full text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none"
        >
          <X aria-hidden="true" className="size-5" />
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The soft teal-to-gold panel with the logo: a short band at the top of the
 * sheet on phones, the left half of the card from 768px.
 */
function BrandPanel() {
  return (
    <div
      aria-hidden="true"
      className="from-brand via-brand-deep to-gold relative isolate flex h-32 items-center justify-center overflow-hidden bg-gradient-to-br md:h-auto md:min-h-[26rem] md:flex-col"
    >
      {/* Soft gold and teal glows for depth. */}
      <span className="bg-gold/45 absolute -right-16 -bottom-20 -z-10 size-64 rounded-full blur-3xl" />
      <span className="bg-teal-400/30 absolute -top-20 -left-16 -z-10 size-56 rounded-full blur-3xl" />
      <span className="ring-gold-light/25 absolute inset-3 -z-10 rounded-xl ring-1 max-md:hidden" />
      <Logo
        className="h-auto w-16 drop-shadow-[0_8px_20px_rgb(0_0_0/0.35)] md:w-28"
        priority
        size={112}
        variant="badge"
      />
      <p className="font-heading text-gold-light mt-5 text-lg tracking-wide italic max-md:hidden">
        {siteConfig.tagline}
      </p>
    </div>
  );
}
