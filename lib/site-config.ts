/**
 * Single source of truth for storefront content and business details.
 *
 * Values that only the owner can supply are marked with `TODO(owner)`.
 * Replace them (or set the matching environment variable) before launch.
 * Never copy these values into another component or page.
 */

import { formatPrice } from "@/lib/format";

const TODO_PREFIX = "TODO(owner): ";

function ownerTodo(detail: string): string {
  return `${TODO_PREFIX}${detail}`;
}

function positiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export const siteConfig = {
  storeName: "Art Passion",
  tagline: "the passion of art",
  whatsappNumber:
    process.env.WHATSAPP_NUMBER?.trim() ||
    ownerTodo("add the WhatsApp number in international format, digits only"),
  contactEmail:
    process.env.CONTACT_EMAIL?.trim() ||
    ownerTodo("add the shop contact email address"),
  instagramUrl:
    process.env.INSTAGRAM_URL?.trim() ||
    ownerTodo("add the Instagram profile URL"),
  facebookUrl:
    process.env.FACEBOOK_URL?.trim() ||
    ownerTodo("add the Facebook page URL"),
  city:
    process.env.SHOP_CITY?.trim() || ownerTodo("add the shop city"),
  country: "Pakistan",
  deliveryFee: positiveInteger(process.env.SHIPPING_FLAT_RATE, 350),
  freeDeliveryThreshold: positiveInteger(
    process.env.FREE_SHIPPING_THRESHOLD,
    5000,
  ),
  /** Gift wrapping fee per order, whole rupees. Set with GIFT_WRAP_FEE. */
  giftWrapFee: positiveInteger(process.env.GIFT_WRAP_FEE, 100),
  easypaisaAccountName:
    process.env.EASYPAISA_ACCOUNT_NAME?.trim() ||
    ownerTodo("add the Easypaisa account holder name"),
  easypaisaNumber:
    process.env.EASYPAISA_NUMBER?.trim() ||
    ownerTodo("add the Easypaisa mobile number"),
} as const;

/**
 * The delivery line shown in the footer, product pages and shipping content.
 * Derived from siteConfig so the amount is never written twice.
 */
export const deliveryInfoLine = `Flat ${formatPrice(siteConfig.deliveryFee)} delivery, free delivery on orders of ${formatPrice(siteConfig.freeDeliveryThreshold)} or more`;

/** Both Easypaisa settings are filled in, so customers can be shown them. */
export function hasEasypaisaDetails(
  config: { easypaisaAccountName: string; easypaisaNumber: string } = siteConfig,
): boolean {
  return (
    !isOwnerTodo(config.easypaisaAccountName) &&
    !isOwnerTodo(config.easypaisaNumber)
  );
}

/** Shown instead of placeholder text when the Easypaisa settings are missing. */
export const EASYPAISA_MISSING_MESSAGE =
  "Please message us for payment details before sending money.";

export function isOwnerTodo(value: string): boolean {
  return value.startsWith(TODO_PREFIX);
}
