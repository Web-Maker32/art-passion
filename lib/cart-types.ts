import type { CustomisationLine } from "@/lib/customisation";

export type CartLine = {
  itemId: string;
  variantId: string;
  productTitle: string;
  productSlug: string;
  imageUrl: string | null;
  imageAlt: string;
  variantLabel: string;
  /** Customise choices to show under the variant; empty for a standard item. */
  customisation: CustomisationLine[];
  quantity: number;
  unitPrice: number;
  stock: number;
  madeToOrder: boolean;
  maxQuantity: number;
  lineTotal: number;
  available: boolean;
  editable: boolean;
  message: string | null;
};

export type CartView = {
  cartId: string | null;
  items: CartLine[];
  itemCount: number;
  subtotal: number;
  unavailableCount: number;
};

export type CartActionResult = {
  retryAfterSeconds?: number;
  ok: boolean;
  message: string;
  cart: CartView;
};

export function emptyCartView(): CartView {
  return {
    cartId: null,
    items: [],
    itemCount: 0,
    subtotal: 0,
    unavailableCount: 0,
  };
}
