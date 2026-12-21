import type { ReactNode } from "react";
import { AnnouncementBar } from "@/components/storefront/announcement-bar";
import { SiteFooter } from "@/components/storefront/site-footer";
import { SiteHeader } from "@/components/storefront/site-header";
import { WhatsAppFloat } from "@/components/storefront/whatsapp-float";
import { getAllCategories } from "@/lib/queries/categories";
import { buildWhatsAppLink } from "@/lib/whatsapp";

/**
 * Loads the footer categories here, so pages that import icons from
 * site-footer.tsx do not pull in the database client.
 */
async function StorefrontFooter() {
  return <SiteFooter categories={await getAllCategories()} />;
}

/**
 * Storefront-only chrome: skip link, site header (which includes the mini-cart),
 * main landmark, footer and the floating WhatsApp button.
 *
 * Rendered by the storefront route-group layouts and the home page only. The
 * admin area is a sibling of those groups under the root layout, so it never
 * inherits this chrome. The root layout keeps the shared shell (html/body,
 * fonts, theme provider and the Toaster) so both areas stay themed.
 */
export function StorefrontChrome({ children }: { children: ReactNode }) {
  const whatsappHref = buildWhatsAppLink({
    number: process.env.WHATSAPP_NUMBER,
    message:
      "Hello Art Passion! I would like to know more about your handmade products.",
  });
  return (
    <>
      <a
        className="bg-card text-foreground sr-only rounded-md px-4 py-2 focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50"
        href="#main-content"
      >
        Skip to content
      </a>
      {/* Outside the header's Suspense boundary: static, in the first HTML
          and rendered once, so it never pops in above the page. */}
      <AnnouncementBar />
      <SiteHeader />
      <main
        className="flex-1 scroll-mt-20 pb-[88px] sm:scroll-mt-[88px]"
        id="main-content"
        tabIndex={-1}
      >
        {children}
      </main>
      <StorefrontFooter />
      <WhatsAppFloat href={whatsappHref} />
    </>
  );
}
