import type { CartLine, CartView } from "@/lib/cart-types";
import {
  isVariantAvailable,
  maxQuantityForVariant,
} from "@/lib/availability";
import {
  activeCustomisation,
  customisationLines,
  readCustomisationChoices,
  resolveCustomisation,
  unpricedChoiceLines,
} from "@/lib/customisation";

export type CartItemRecord = {
  id: string;
  variantId: string;
  quantity: number;
  unitPrice: number;
  /** Present on customised lines only. */
  choices?: unknown;
  variant: {
    label: string;
    price: number;
    stock: number;
    product: {
      title: string;
      slug: string;
      status: "DRAFT" | "PUBLISHED" | "HIDDEN";
      madeToOrder?: boolean;
      customisable?: boolean;
      customisation?: unknown;
      images: Array<{ url: string; alt: string }>;
    };
  };
};

export function addQuantityWithinLimits(
  currentQuantity: number,
  requestedQuantity: number,
  stock: number,
  madeToOrder = false,
): { quantity: number; clamped: boolean } {
  const quantity = Math.min(
    currentQuantity + requestedQuantity,
    maxQuantityForVariant({ madeToOrder, stock }),
  );
  return {
    quantity,
    clamped: quantity !== currentQuantity + requestedQuantity,
  };
}

/**
 * The most one line may hold when other lines use the same variant's stock.
 * Can be zero or less when those lines already take everything.
 */
export function maxQuantityBesideOtherLines(
  availability: { madeToOrder: boolean; stock: number },
  otherLinesQuantity: number,
): number {
  return maxQuantityForVariant({
    madeToOrder: availability.madeToOrder,
    stock: availability.stock - otherLinesQuantity,
  });
}

/** Current price and lines to show for a record, or null if no longer offered. */
function priceRecord(record: CartItemRecord) {
  const { variant } = record;
  if (record.choices === undefined) {
    return { unitPrice: variant.price, customisation: [] };
  }
  const choices = readCustomisationChoices(record.choices);
  const resolved =
    choices &&
    resolveCustomisation(
      activeCustomisation(variant.product),
      choices,
      variant.price,
    );
  return resolved
    ? {
        unitPrice: resolved.unitPrice,
        customisation: customisationLines(resolved.summary),
      }
    : null;
}

export function buildCartView(
  cartId: string | null,
  records: CartItemRecord[],
): CartView {
  // Lines with different choices share one variant's stock.
  const quantityByVariant = new Map<string, number>();
  for (const { variantId, quantity } of records) {
    quantityByVariant.set(
      variantId,
      (quantityByVariant.get(variantId) ?? 0) + quantity,
    );
  }

  const items: CartLine[] = records.map((record) => {
    const { product } = record.variant;
    const madeToOrder = product.madeToOrder ?? false;
    const availability = { madeToOrder, stock: record.variant.stock };
    const published = product.status === "PUBLISHED";
    const available = isVariantAvailable(availability);
    const variantQuantity = quantityByVariant.get(record.variantId) ?? 0;
    const shared = variantQuantity > record.quantity;
    const exceedsStock = !madeToOrder && variantQuantity > record.variant.stock;
    const priced = priceRecord(record);
    const unitPrice = priced?.unitPrice ?? record.unitPrice;
    const unavailable = !published || !available || exceedsStock || !priced;

    let message: string | null = null;
    if (!published || !available) {
      message = "No longer available";
    } else if (!priced) {
      message =
        "The options for this item have changed. Remove it, then choose again on the product page.";
    } else if (exceedsStock) {
      message = shared
        ? `Only ${record.variant.stock} in stock across your choices. Reduce or remove one to continue.`
        : `Only ${record.variant.stock} in stock. Reduce the quantity to continue.`;
    } else if (record.unitPrice !== unitPrice) {
      message = "Price updated";
    }

    return {
      itemId: record.id,
      variantId: record.variantId,
      productTitle: product.title,
      productSlug: product.slug,
      imageUrl: product.images[0]?.url ?? null,
      imageAlt: product.images[0]?.alt || product.title,
      variantLabel: record.variant.label,
      customisation:
        priced?.customisation ??
        unpricedChoiceLines(readCustomisationChoices(record.choices)),
      quantity: record.quantity,
      unitPrice,
      stock: record.variant.stock,
      madeToOrder,
      maxQuantity: maxQuantityBesideOtherLines(
        availability,
        variantQuantity - record.quantity,
      ),
      lineTotal: unitPrice * record.quantity,
      available: !unavailable,
      editable: published && available && priced !== null,
      message,
    };
  });

  return {
    cartId,
    items,
    itemCount: items.reduce((count, item) => count + item.quantity, 0),
    subtotal: items.reduce(
      (total, item) => total + (item.available ? item.lineTotal : 0),
      0,
    ),
    unavailableCount: items.filter((item) => !item.available).length,
  };
}
