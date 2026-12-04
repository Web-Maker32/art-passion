import { MessageCircle } from "lucide-react";
import { CtaLink } from "@/components/content/cta";
import { PageSection, PageShell } from "@/components/content/PageShell";
import { contentMetadata } from "@/lib/content/metadata";
import { policyText } from "@/lib/content/legal";
import { formatPrice } from "@/lib/format";
import { siteConfig } from "@/lib/site-config";
import { buildWhatsAppLink } from "@/lib/whatsapp";

export const metadata = contentMetadata({
  title: "Shipping and exchanges",
  description:
    "How Art Passion packs and posts handmade orders across Pakistan, what delivery costs, how long it takes, and how exchanges work.",
  path: "/shipping-and-returns",
});

export default function ShippingAndExchangesPage() {
  const whatsapp = buildWhatsAppLink({
    number: siteConfig.whatsappNumber,
    message: "Hello Art Passion! I have a question about shipping or an exchange.",
  });

  return (
    <PageShell
      intro="How your parcel gets to you, and what to do if something is not right."
      title="Shipping and exchanges"
    >
      <PageSection heading="Delivery charges">
        <p>
          Delivery is a flat {formatPrice(siteConfig.deliveryFee)} per order
          anywhere in Pakistan. Orders of{" "}
          {formatPrice(siteConfig.freeDeliveryThreshold)} or more are delivered
          free.
        </p>
        <p>
          The delivery charge is added automatically at checkout, and the full
          total is shown before you place the order.
        </p>
      </PageSection>

      <PageSection heading="Delivery time">
        <p>{policyText.dispatch()}</p>
      </PageSection>

      <PageSection heading="Track your parcel">
        <p>
          Check your order status with your order number and checkout phone
          number. Courier details appear when they are available.
        </p>
        <CtaLink href="/track-order" variant="outline">
          Track order
        </CtaLink>
      </PageSection>

      <PageSection heading="How orders are packed">
        <p>
          Every order is packed by hand. Pieces are wrapped so they do not move
          around in transit, and small parts are kept together so nothing is
          missing when the parcel is opened.
        </p>
        <p>
          If your order is a gift, add a gift message at checkout. Gift messages
          are copied exactly as written, so please check the spelling.
        </p>
        <p>{policyText.giftWrapping}</p>
      </PageSection>

      <PageSection heading="Handmade items">
        <p>
          Because everything is made by hand, small differences in colour,
          stitching, shape or finish are normal. These are not faults; they are
          part of what makes each piece individual.
        </p>
      </PageSection>

      <PageSection heading="Exchanges">
        <p>{policyText.exchanges}</p>
      </PageSection>

      <PageSection heading="Custom items">
        <p>{policyText.customItems}</p>
        <p>{policyText.refunds}</p>
      </PageSection>

      <PageSection heading="Wrong items">
        <p>{policyText.wrongItem}</p>
        {whatsapp ? (
          <CtaLink href={whatsapp} variant="outline">
            <MessageCircle aria-hidden="true" className="size-5" />
            Message us on WhatsApp
          </CtaLink>
        ) : (
          <CtaLink href="/contact" variant="outline">
            Contact us
          </CtaLink>
        )}
      </PageSection>
    </PageShell>
  );
}
