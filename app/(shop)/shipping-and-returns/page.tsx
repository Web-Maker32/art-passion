import { PackageSearch } from "lucide-react";
import { CtaLink } from "@/components/content/cta";
import {
  fromPolicySections,
  PolicyPage,
  type PolicyPageSection,
} from "@/components/content/policy-page";
import { contentMetadata } from "@/lib/content/metadata";
import {
  exchangePolicySections,
  exchangesIntro,
  policyText,
} from "@/lib/content/legal";
import { formatPrice } from "@/lib/format";
import { siteConfig } from "@/lib/site-config";

export const metadata = contentMetadata({
  title: "Shipping and exchanges",
  description:
    "How Art Passion packs and posts handmade orders across Pakistan, what delivery costs, how long it takes, and how exchanges and refunds work.",
  path: "/shipping-and-returns",
});

const shippingSections: PolicyPageSection[] = [
  {
    id: "delivery-charges",
    heading: "Delivery charges",
    content: (
      <>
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
      </>
    ),
  },
  {
    id: "delivery-time",
    heading: "Delivery time",
    content: <p>{policyText.dispatch()}</p>,
  },
  {
    id: "track-your-parcel",
    heading: "Track your parcel",
    content: (
      <>
        <p>
          Check your order status with your order number and checkout phone
          number. Courier details appear when they are available.
        </p>
        <CtaLink href="/track-order" variant="outline">
          <PackageSearch aria-hidden="true" className="size-5" />
          Track order
        </CtaLink>
      </>
    ),
  },
  {
    id: "packing",
    heading: "How orders are packed",
    content: (
      <>
        <p>
          Every order is packed by hand. Pieces are wrapped so they do not move
          around in transit, and small parts are kept together so nothing is
          missing when the parcel is opened.
        </p>
        <p>
          If your order is a gift, add a gift message at checkout. Gift messages
          are copied exactly as written, so please check the spelling.
        </p>
      </>
    ),
  },
];

export default function ShippingAndExchangesPage() {
  return (
    <PolicyPage
      intro={exchangesIntro}
      sections={[
        ...shippingSections,
        ...fromPolicySections(exchangePolicySections),
      ]}
      title="Shipping and exchanges"
      whatsappMessage="Hello Art Passion! I have a question about shipping or an exchange."
    />
  );
}
