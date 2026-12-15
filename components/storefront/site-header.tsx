import { Suspense } from "react";
import { getCart } from "@/lib/cart";
import { emptyCartView } from "@/lib/cart-types";
import { customerSeesAdminLink } from "@/lib/customer-admin-link";
import { getCurrentCustomer } from "@/lib/customer-auth";
import { isGoogleLoginEnabled } from "@/lib/customer-google";
import { calculateShippingFee } from "@/lib/shipping";
import { siteConfig } from "@/lib/site-config";
import { SiteHeaderPresentation } from "@/components/storefront/site-header-presentation";

export function SiteHeader() {
  return (
    <Suspense
      fallback={
        <SiteHeaderPresentation
          cart={emptyCartView()}
          deliveryFee={0}
          freeDeliveryThreshold={siteConfig.freeDeliveryThreshold}
        />
      }
    >
      <HeaderWithCart />
    </Suspense>
  );
}

async function HeaderWithCart() {
  // A failed account lookup must never take the header down.
  const [cart, customer] = await Promise.all([
    getCart(),
    getCurrentCustomer().catch(() => null),
  ]);
  // Decided here on the server; the client only renders it.
  const showAdminLink = customer
    ? await customerSeesAdminLink(customer.id, customer.email).catch(() => false)
    : false;
  return (
    <SiteHeaderPresentation
      account={customer ? { name: customer.name, showAdminLink } : null}
      cart={cart}
      deliveryFee={calculateShippingFee(cart.subtotal)}
      googleEnabled={isGoogleLoginEnabled()}
      freeDeliveryThreshold={siteConfig.freeDeliveryThreshold}
    />
  );
}
