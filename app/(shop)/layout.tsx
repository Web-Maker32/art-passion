import type { ReactNode } from "react";
import { SiteAnalytics } from "@/components/analytics/site-analytics";
import { StorefrontChrome } from "@/components/storefront/storefront-chrome";

// Storefront chrome lives here (not the root layout) so it never wraps /admin.
// Analytics sits here for the same reason: admin visits are never counted.
export default function ShopLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <StorefrontChrome>{children}</StorefrontChrome>
      <SiteAnalytics />
    </>
  );
}
