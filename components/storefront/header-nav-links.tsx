"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  isNavigationLinkActive,
  navigationLinks,
} from "@/components/storefront/navigation-links";

/**
 * Desktop header links. This is the only part of the header that reads the
 * current path, so a route change re-renders these seven links and not the
 * cart, account menu, mobile menu and welcome popup next to them (which made
 * header clicks slow to respond, as Vercel's toolbar showed).
 */
export function HeaderNavLinks() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main navigation"
      className="hidden items-center gap-5 lg:flex xl:gap-7"
    >
      {navigationLinks.map(({ href, label }) => {
        const active = isNavigationLinkActive(href, pathname);
        return (
          <Link
            aria-current={active ? "page" : undefined}
            className={`focus-visible:outline-gold-light after:bg-gold-light motion-safe:after:duration-interaction motion-safe:after:ease-interaction relative inline-flex min-h-11 items-center rounded-sm py-2 text-sm font-medium transition-colors after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full hover-fine:hover:after:scale-x-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:after:scale-x-100 motion-safe:after:transition-transform motion-reduce:after:transition-none ${
              active
                ? "text-gold-light after:scale-x-100"
                : "text-brand-foreground hover-fine:hover:text-gold-light"
            }`}
            href={href}
            key={label}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
