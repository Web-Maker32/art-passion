import { formatPrice } from "@/lib/format";
import { isOwnerTodo, siteConfig } from "@/lib/site-config";

/**
 * Shared dates, review notes and policy wording for the shipping, FAQ, terms
 * and privacy pages. Update the date when the policy text changes. A fixed
 * string keeps static prerendering deterministic.
 */
export const legalLastUpdated = "3 December 2026";

/**
 * Launch blocker on the admin checklist. Set to true only after the owner has
 * read and approved the policy text below. This is not legal advice.
 */
export const ownerApprovedPolicyText = false;

function shopCityName(): string {
  return isOwnerTodo(siteConfig.city) ? "the shop's city" : siteConfig.city;
}

/** Owner-approved policy wording, shared so every page says the same thing. */
export const policyText = {
  dispatch: () =>
    `Ready items are usually dispatched in 2–3 working days. After dispatch, delivery usually takes 2–4 working days in ${shopCityName()} and 4–7 working days elsewhere in Pakistan. Made-to-order items also need the preparation time shown on the product page. Tracking details are shown on the Track order page and can also be sent to you on WhatsApp. These times are estimates, not guarantees.`,
  exchanges:
    "We do not accept returns. We offer exchanges only, for ready-made and made-to-order items, within 7 days of delivery. Please contact us before sending anything back. The customer pays delivery for an exchange.",
  wrongItem:
    "If we send the wrong item, contact us within 7 days of delivery with your order number. We will exchange it and pay delivery both ways.",
  unavailableItems:
    "If an item becomes unavailable, we will contact you to agree on a replacement. We do not offer refunds for unavailable items.",
  refunds:
    "If we ask for an advance payment on a custom order, it is refundable only if the order is cancelled before work starts. Refunds are sent by Easypaisa within 7 days.",
  customItems:
    "You can cancel a custom item before work starts. Custom items are made to your confirmed details. We will fix damage, defects or differences from the details you confirmed. Please check all spellings and details before confirming.",
  // The price comes from GIFT_WRAP_FEE, the same setting checkout charges.
  giftWrapping: `Gift wrapping costs ${formatPrice(siteConfig.giftWrapFee)} per order. Choose it at checkout.`,
  responseTime: "We usually reply within 2 working days.",
  records:
    "We keep order records for as long as needed for accounting and legal duties. We keep unaccepted custom requests and their photos for up to 12 months, and we delete them on request.",
  cookies:
    "We use a cart cookie to remember your cart and, after checkout, an order cookie that lets you open your order page. Each lasts up to 30 days. Admin sign-in uses a separate cookie that lasts up to 3 days. Your browser's local storage remembers your light or dark theme choice and, on the shop's admin pages only, whether the admin menu is collapsed. We do not use analytics or advertising cookies.",
} as const;
