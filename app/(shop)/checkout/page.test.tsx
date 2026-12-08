import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CartView } from "@/lib/cart-types";

const { getCartMock, lastOrderMock, redirectMock } = vi.hoisted(() => {
  // siteConfig reads this once, when the page module is imported.
  process.env.CONTACT_EMAIL = "hello@example.test";
  return {
    getCartMock: vi.fn(),
    lastOrderMock: vi.fn(),
    redirectMock: vi.fn((url: string) => {
      throw new Error(`NEXT_REDIRECT ${url}`);
    }),
  };
});

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect: redirectMock }));
vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));
vi.mock("@/lib/cart", () => ({ getCart: getCartMock }));
vi.mock("@/lib/order-access", () => ({ getLastOrderNumber: lastOrderMock }));
vi.mock("@/components/storefront/checkout-form", () => ({
  CheckoutForm: () => null,
}));
vi.mock("@/components/storefront/checkout-summary", () => ({
  CheckoutSummary: () => null,
}));

import CheckoutPage from "@/app/(shop)/checkout/page";

const emptyCart: CartView = {
  cartId: "cart-1",
  items: [],
  itemCount: 0,
  subtotal: 0,
  unavailableCount: 0,
};

beforeEach(() => {
  getCartMock.mockReset();
  lastOrderMock.mockReset();
  redirectMock.mockClear();
});

describe("CheckoutPage after an order is placed", () => {
  it("opens the order just placed instead of the cart when the cart is empty", async () => {
    // Placing the order empties the cart and refreshes /checkout before the
    // browser reaches the confirmation page.
    getCartMock.mockResolvedValue(emptyCart);
    lastOrderMock.mockResolvedValue("AP-2026-0001");

    await expect(CheckoutPage()).rejects.toThrow("NEXT_REDIRECT");

    expect(redirectMock).toHaveBeenCalledTimes(1);
    expect(redirectMock).toHaveBeenCalledWith("/order/AP-2026-0001");
  });

  it("still sends an empty cart to /cart when no order was just placed", async () => {
    getCartMock.mockResolvedValue(emptyCart);
    lastOrderMock.mockResolvedValue(null);

    await expect(CheckoutPage()).rejects.toThrow("NEXT_REDIRECT");

    expect(redirectMock).toHaveBeenCalledWith("/cart");
  });
});
