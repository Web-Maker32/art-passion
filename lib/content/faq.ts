import { policyText } from "@/lib/content/legal";
import { deliveryInfoLine } from "@/lib/site-config";

export type FaqItem = {
  question: string;
  answer: string;
};

/**
 * Storefront FAQ copy. Kept here so the page stays presentational and the
 * questions can be tested. Policy answers come from `policyText`, so the FAQ
 * and the policy pages always say the same thing.
 */
export const faqItems: FaqItem[] = [
  {
    question: "How do I place an order?",
    answer: `Choose the items you love, add them to your cart, and continue to checkout. Enter your delivery details and place the order. You will receive an order number, which you can use when contacting us. ${policyText.unavailableItems}`,
  },
  {
    question: "Which payment methods can you accept?",
    answer:
      "Online orders are paid by Easypaisa wallet transfer. You place the order first, then send the payment and share a screenshot with your order number. Cash on delivery can be arranged separately through WhatsApp and is not offered as a checkout option.",
  },
  {
    question: "How much does delivery cost?",
    answer: `${deliveryInfoLine}. Delivery is added at checkout, and the final total is shown before you place your order.`,
  },
  {
    question: "How long will my order take to arrive?",
    answer: policyText.dispatch(),
  },
  {
    question:
      "Why does my handmade item look slightly different from the photos?",
    answer:
      "Every piece is made by hand, so small differences in colour, stitching, shape, or finish are normal and part of what makes it unique. We do our best to show colours accurately, but screens can also vary.",
  },
  {
    question: "Can I request a custom order?",
    answer:
      "Yes. Use our custom order page to send a request or message us on WhatsApp. Sending a request does not confirm an order or a price. We will contact you to discuss whether it is possible.",
  },
  {
    question: "Do you offer gift wrapping?",
    answer: policyText.giftWrapping,
  },
  {
    question: "Are the play sets suitable for young children?",
    answer:
      "Each product page shows a recommended age and a safety note. Please read them before buying, and keep small parts away from children under three. Adult supervision is recommended for craft activities.",
  },
  {
    question: "How can I check my order status?",
    answer:
      "Use the Track order page with your order number and checkout phone number. The order link shown after checkout works for 30 days.",
  },
  {
    question: "Can I exchange an item?",
    answer: `${policyText.exchanges} ${policyText.wrongItem}`,
  },
];

/**
 * Supporting details reused by the contact page.
 * Payment account details live in `siteConfig` and are read directly there.
 */
export const contactDetails = {
  responseTime: policyText.responseTime,
};
