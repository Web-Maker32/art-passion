import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CartView } from "@/lib/cart-types";

const { getCartMock } = vi.hoisted(() => {
  // siteConfig reads this once, when the page module is imported.
  process.env.CONTACT_EMAIL = "hello@example.test";
  return { getCartMock: vi.fn() };
});

vi.mock("@/lib/cart", () => ({ getCart: getCartMock }));
vi.mock("@/components/storefront/cart-controls", () => ({
  CartItemControls: () => null,
  ClearCartButton: () => null,
}));
vi.mock("next/image", () => ({ default: () => null }));

import CartPage from "@/app/(shop)/cart/page";

const emptyCart: CartView = {
  cartId: "cart-1",
  items: [],
  itemCount: 0,
  subtotal: 0,
  unavailableCount: 0,
};

const item: CartView["items"][number] = {
  itemId: "item-1",
  variantId: "variant-1",
  productTitle: "Felt Rose Kit",
  productSlug: "felt-rose-kit",
  imageUrl: null,
  imageAlt: "Felt Rose Kit",
  variantLabel: "Large",
  customisation: [],
  quantity: 1,
  unitPrice: 1800,
  stock: 3,
  madeToOrder: false,
  maxQuantity: 3,
  lineTotal: 1800,
  available: true,
  editable: true,
  message: null,
};

const filledCart: CartView = {
  ...emptyCart,
  items: [item],
  itemCount: 1,
  subtotal: 1800,
};

async function renderLinks(cart: CartView) {
  getCartMock.mockResolvedValue(cart);
  const { renderToStaticMarkup } = await import("react-dom/server");
  const root = document.createElement("div");
  root.innerHTML = renderToStaticMarkup(await CartPage());
  return {
    whatsapp: [
      ...root.querySelectorAll<HTMLAnchorElement>('a[href^="https://wa.me/"]'),
    ],
    email: root.querySelectorAll('a[href="mailto:hello@example.test"]'),
  };
}

describe("cart page contact options", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows only the order button and keeps email when the cart has items", async () => {
    const { whatsapp, email } = await renderLinks(filledCart);

    expect(whatsapp).toHaveLength(1);
    expect(whatsapp[0].textContent).toContain("Order cart on WhatsApp");
    expect(whatsapp[0].href).toContain("https://wa.me/923001234567?");
    expect(email).toHaveLength(1);
  });

  it("keeps the order button when an item is unavailable", async () => {
    const { whatsapp } = await renderLinks({
      ...filledCart,
      items: [{ ...item, available: false, message: "Out of stock" }],
      unavailableCount: 1,
    });

    expect(whatsapp).toHaveLength(1);
    expect(whatsapp[0].textContent).toContain("Order cart on WhatsApp");
  });

  it("keeps one general WhatsApp option and email when the cart is empty", async () => {
    const { whatsapp, email } = await renderLinks(emptyCart);

    expect(whatsapp).toHaveLength(1);
    expect(whatsapp[0].textContent).not.toContain("Order cart");
    expect(whatsapp[0].href).toContain("https://wa.me/923001234567?");
    expect(email).toHaveLength(1);
  });
});
