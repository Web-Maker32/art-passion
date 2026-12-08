import Link from "next/link";
import { PolicyPage, type PolicyPageSection } from "@/components/content/policy-page";
import { policyText } from "@/lib/content/legal";
import { contentMetadata } from "@/lib/content/metadata";
import { deliveryInfoLine, siteConfig } from "@/lib/site-config";

export const metadata = contentMetadata({
  title: "Terms",
  description:
    "The basics of ordering handmade pieces from Art Passion: prices in Pakistani rupees, Easypaisa payment, delivery, exchanges, custom items and handmade variations.",
  path: "/terms",
});

const inlineLink =
  "text-brand dark:text-gold-light font-medium underline underline-offset-4";

const sections: PolicyPageSection[] = [
  {
    id: "about-these-terms",
    heading: "About these terms",
    content: (
      <p>
        By placing an order with {siteConfig.storeName} you agree to the points
        below. If anything is unclear, please ask before ordering rather than
        after.
      </p>
    ),
  },
  {
    id: "handmade-variations",
    heading: "Products and handmade variations",
    content: (
      <>
        <p>
          Every piece is made by hand, in small batches. Small differences in
          colour, stitching, shape or finish are normal and are not faults. We
          try to show colours accurately, but screens can vary.
        </p>
        <p>
          Recommended ages and safety notes are shown on each product page.
          Please read them before buying, especially for young children.
          Orders must be placed by an adult.
        </p>
      </>
    ),
  },
  {
    id: "prices-and-payment",
    heading: "Prices and payment",
    content: (
      <>
        <p>
          All prices are in Pakistani rupees, and the total is shown before you
          place an order. Online orders are paid by Easypaisa wallet transfer.
        </p>
        <p>{policyText.cashOnDelivery}</p>
      </>
    ),
  },
  {
    id: "placing-an-order",
    heading: "Placing an order",
    content: (
      <>
        <p>
          An order is accepted once it has been placed at checkout and the
          payment has been confirmed.
        </p>
        <p>{policyText.unavailableItems}</p>
        <p>
          Please check your delivery details before submitting the order. If you
          spot a mistake, message us with the order number as soon as possible.
        </p>
      </>
    ),
  },
  {
    id: "delivery",
    heading: "Delivery",
    content: (
      <>
        <p>{deliveryInfoLine}.</p>
        <p>{policyText.dispatch()}</p>
        <p>{policyText.outsidePakistan}</p>
        <p>
          Full details are on the{" "}
          <Link className={inlineLink} href="/shipping-and-returns">
            shipping and exchanges page
          </Link>
          .
        </p>
      </>
    ),
  },
  {
    id: "exchanges",
    heading: "Exchanges",
    content: (
      <>
        <p>{policyText.exchanges}</p>
        <p>{policyText.wrongItem}</p>
      </>
    ),
  },
  {
    id: "custom-items",
    heading: "Custom and personalised items",
    content: <p>{policyText.customItems}</p>,
  },
  {
    id: "refunds",
    heading: "Refunds",
    content: <p>{policyText.refunds}</p>,
  },
  {
    id: "designs-and-photographs",
    heading: "Designs and photographs",
    content: (
      <p>
        The designs, product photographs and wording on this site belong to{" "}
        {siteConfig.storeName}. Please do not copy them for resale or use them
        as your own without asking first.
      </p>
    ),
  },
  {
    id: "questions",
    heading: "Questions",
    content: (
      <p>
        If a term here does not match what you were told, please{" "}
        <Link className={inlineLink} href="/contact">
          contact us
        </Link>{" "}
        and we will sort it out.
      </p>
    ),
  },
  {
    id: "changes",
    heading: "Changes to these terms",
    content: (
      <p>
        These terms may be updated as the shop changes. The date at the top of
        the page shows when they were last reviewed.
      </p>
    ),
  },
];

export default function TermsPage() {
  return (
    <PolicyPage
      intro="These terms explain the basics of browsing and ordering from the shop."
      sections={sections}
      title="Terms"
      whatsappMessage="Hello Art Passion! I have a question about your terms."
    />
  );
}
