"use client";

import Link from "next/link";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { Moon, Search, Sun } from "lucide-react";
import { Container } from "@/components/storefront/container";
import { Logo } from "@/components/logo";
import { MobileNav } from "@/components/storefront/mobile-nav";
import { HeaderNavLinks } from "@/components/storefront/header-nav-links";
import { MiniCart } from "@/components/storefront/mini-cart";
import { WelcomeLoginDialog } from "@/components/storefront/welcome-login-dialog";
import {
  AccountLink,
  type HeaderAccount,
} from "@/components/storefront/account-menu";
import type { CartView } from "@/lib/cart-types";
import { siteConfig } from "@/lib/site-config";

export function SiteHeaderPresentation({
  cart,
  deliveryFee,
  freeDeliveryThreshold,
  account,
  googleEnabled = false,
}: {
  cart: CartView;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  /** null when logged out; undefined while still loading. */
  account?: HeaderAccount;
  /** Offer "Continue with Google" in the welcome popup. */
  googleEnabled?: boolean;
}) {
  const [scrolled, setScrolled] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();

  useEffect(() => {
    const updateScrollState = () => setScrolled(window.scrollY > 8);
    updateScrollState();
    window.addEventListener("scroll", updateScrollState, { passive: true });
    return () => window.removeEventListener("scroll", updateScrollState);
  }, []);

  return (
    <>
      <header
        className={`bg-brand-header border-gold/50 duration-interaction sticky top-0 z-50 border-b transition-shadow ${
          scrolled ? "shadow-brand-deep/25 shadow-lg" : "shadow-soft"
        }`}
      >
        <Container className="flex h-16 items-center justify-between gap-2 sm:h-[72px] sm:gap-4">
          {/* Named by its text (store name and tagline), which stays in the
              accessibility tree on phones where only the logo shows. */}
          <Link
            className="focus-visible:outline-gold-light flex min-w-0 shrink-0 items-center gap-2.5 rounded-md p-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 sm:gap-3"
            href="/"
          >
            <Logo
              alt=""
              className="h-11 w-auto object-contain sm:h-14"
              priority
              size={56}
              variant="gold"
            />
            <span className="sr-only min-w-0 min-[640px]:not-sr-only min-[640px]:block">
              <span className="font-brand-display text-brand-gold block text-[1.7rem] leading-none font-semibold whitespace-nowrap">
                {siteConfig.storeName}
              </span>{" "}
              <span className="text-brand-foreground/85 mt-1 block text-xs tracking-[0.08em]">
                {siteConfig.tagline}
              </span>
            </span>
          </Link>

          <HeaderNavLinks />

          <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
            <button
              type="button"
              aria-label="Toggle dark mode"
              onClick={() =>
                setTheme(resolvedTheme === "dark" ? "light" : "dark")
              }
              className="text-brand-foreground hover-fine:hover:text-gold-light focus-visible:outline-gold-light duration-interaction hover-fine:hover:bg-brand-foreground/10 inline-flex size-11 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <Sun aria-hidden="true" className="hidden size-5 dark:block" />
              <Moon aria-hidden="true" className="size-5 dark:hidden" />
            </button>
            <Link
              aria-label="Search products"
              className="text-brand-foreground hover-fine:hover:text-gold-light focus-visible:outline-gold-light duration-interaction hover-fine:hover:bg-brand-foreground/10 inline-flex size-11 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
              href="/search"
            >
              <Search aria-hidden="true" className="size-5" />
            </Link>
            <AccountLink account={account} />
            <MiniCart
              cart={cart}
              deliveryFee={deliveryFee}
              freeDeliveryThreshold={freeDeliveryThreshold}
            />
            <div className="lg:hidden">
              <MobileNav account={account} />
            </div>
          </div>
        </Container>
      </header>
      {/* Only once we know the visitor is logged out (not while loading). */}
      <WelcomeLoginDialog
        googleEnabled={googleEnabled}
        loggedOut={account === null}
      />
    </>
  );
}
