import { describe, expect, it } from "vitest";
import {
  addQuantityWithinLimits,
  buildCartView,
  type CartItemRecord,
} from "@/lib/cart-domain";

function cartItem(
  overrides: Partial<CartItemRecord> = {},
): CartItemRecord {
  return {
    id: "item-1",
    variantId: "variant-1",
    quantity: 2,
    unitPrice: 1800,
    variant: {
      label: "Small",
      price: 1800,
      stock: 10,
      product: {
        title: "Felt set",
        slug: "felt-set",
        status: "PUBLISHED",
        images: [{ url: "/felt-set.png", alt: "Felt set" }],
      },
    },
    ...overrides,
  };
}

describe("cart domain", () => {
  it("adds repeated variant quantities to the existing line", () => {
    const firstAdd = addQuantityWithinLimits(0, 2, 10);
    const secondAdd = addQuantityWithinLimits(firstAdd.quantity, 3, 10);

    expect(firstAdd.quantity).toBe(2);
    expect(secondAdd).toEqual({ quantity: 5, clamped: false });
  });

  it("clamps additions to available stock and the per-line maximum", () => {
    expect(addQuantityWithinLimits(3, 4, 5)).toEqual({
      quantity: 5,
      clamped: true,
    });
    expect(addQuantityWithinLimits(19, 5, 30)).toEqual({
      quantity: 20,
      clamped: true,
    });
  });

  it("calculates subtotal and item count from available cart lines", () => {
    const cart = buildCartView("cart-1", [
      cartItem(),
      cartItem({
        id: "item-2",
        variantId: "variant-2",
        quantity: 1,
        variant: {
          label: "Large",
          price: 2500,
          stock: 4,
          product: {
            title: "Paint kit",
            slug: "paint-kit",
            status: "PUBLISHED",
            images: [],
          },
        },
      }),
    ]);

    expect(cart.itemCount).toBe(3);
    expect(cart.subtotal).toBe(6100);
    expect(cart.unavailableCount).toBe(0);
  });

  it("flags hidden products and excludes them from the subtotal", () => {
    const cart = buildCartView("cart-1", [
      cartItem({
        variant: {
          ...cartItem().variant,
          product: {
            ...cartItem().variant.product,
            status: "HIDDEN",
          },
        },
      }),
    ]);

    expect(cart.items[0]).toMatchObject({
      available: false,
      message: "No longer available",
    });
    expect(cart.unavailableCount).toBe(1);
    expect(cart.subtotal).toBe(0);
  });

  it("flags sold-out variants as unavailable", () => {
    const cart = buildCartView("cart-1", [
      cartItem({ variant: { ...cartItem().variant, stock: 0 } }),
    ]);

    expect(cart.items[0]).toMatchObject({
      available: false,
      editable: false,
      message: "No longer available",
    });
    expect(cart.subtotal).toBe(0);
  });

  it("uses the current price and flags a changed price", () => {
    const cart = buildCartView("cart-1", [
      cartItem({
        unitPrice: 1800,
        variant: { ...cartItem().variant, price: 2000 },
      }),
    ]);

    expect(cart.items[0]).toMatchObject({
      unitPrice: 2000,
      lineTotal: 4000,
      available: true,
      message: "Price updated",
    });
    expect(cart.subtotal).toBe(4000);
  });

  it("flags cart quantities that exceed reduced stock", () => {
    const cart = buildCartView("cart-1", [
      cartItem({
        quantity: 4,
        variant: { ...cartItem().variant, stock: 2 },
      }),
    ]);

    expect(cart.items[0].available).toBe(false);
    expect(cart.items[0].message).toContain("Only 2 in stock");
  });

  it("clamps made-to-order additions to the per-line maximum, not stock", () => {
    expect(addQuantityWithinLimits(0, 25, 0, true)).toEqual({
      quantity: 20,
      clamped: true,
    });
    expect(addQuantityWithinLimits(18, 1, 0, true)).toEqual({
      quantity: 19,
      clamped: false,
    });
  });

  it("keeps made-to-order lines available with zero stock", () => {
    const cart = buildCartView("cart-1", [
      cartItem({
        quantity: 3,
        variant: {
          ...cartItem().variant,
          stock: 0,
          product: { ...cartItem().variant.product, madeToOrder: true },
        },
      }),
    ]);

    expect(cart.items[0]).toMatchObject({
      available: true,
      editable: true,
      madeToOrder: true,
      maxQuantity: 20,
      message: null,
    });
    expect(cart.subtotal).toBe(5400);
    expect(cart.unavailableCount).toBe(0);
  });
});

describe("customised cart lines", () => {
  const setup = {
    colours: ["Red", "Blue"],
    items: [],
    extras: [{ name: "Card", price: 150 }],
    noteLabel: "",
  };
  const choices = { colour: "Red", items: [], extras: ["Card"], note: "" };

  function customisedItem(
    overrides: Partial<CartItemRecord> = {},
    { stock = 10, customisation = setup as unknown } = {},
  ): CartItemRecord {
    const { variant } = cartItem();
    return cartItem({
      unitPrice: 1950,
      choices,
      variant: {
        ...variant,
        stock,
        product: { ...variant.product, customisable: true, customisation },
      },
      ...overrides,
    });
  }

  it("prices the line from the product's current setup", () => {
    const cart = buildCartView("cart-1", [customisedItem()]);
    expect(cart.items[0]).toMatchObject({
      unitPrice: 1950,
      lineTotal: 3900,
      available: true,
      message: null,
    });
    expect(cart.items[0].customisation.map(({ label }) => label)).toEqual([
      "Colour",
      "Extra",
    ]);
    expect(cart.subtotal).toBe(3900);
  });

  it("uses and flags a changed extra price", () => {
    const cart = buildCartView("cart-1", [
      customisedItem(
        {},
        {
          customisation: { ...setup, extras: [{ name: "Card", price: 200 }] },
        },
      ),
    ]);
    expect(cart.items[0]).toMatchObject({
      unitPrice: 2000,
      available: true,
      message: "Price updated",
    });
    expect(cart.subtotal).toBe(4000);
  });

  it.each([
    ["an option was removed", { ...setup, extras: [] }],
    ["the setup is gone", null],
  ])("blocks the line when %s", (_name, customisation) => {
    const cart = buildCartView("cart-1", [
      customisedItem({}, { customisation }),
      cartItem({ id: "item-2", variantId: "variant-2", quantity: 1 }),
    ]);
    expect(cart.items[0]).toMatchObject({ available: false, editable: false });
    expect(cart.items[0].message).toContain("options for this item have changed");
    // The old choices stay visible so the customer knows what to pick again.
    expect(cart.items[0].customisation).toEqual([
      { label: "Colour", value: "Red" },
      { label: "Extra", value: "Card" },
    ]);
    expect(cart.unavailableCount).toBe(1);
    expect(cart.subtotal).toBe(1800);
  });

  it("blocks a line whose choices cannot be read", () => {
    const cart = buildCartView("cart-1", [customisedItem({ choices: null })]);
    expect(cart.items[0]).toMatchObject({
      available: false,
      editable: false,
      customisation: [],
    });
    expect(cart.subtotal).toBe(0);
  });

  it("flags lines that together exceed the shared stock", () => {
    const cart = buildCartView("cart-1", [
      customisedItem({ quantity: 3 }, { stock: 5 }),
      customisedItem(
        { id: "item-2", quantity: 3, choices: { ...choices, colour: "Blue" } },
        { stock: 5 },
      ),
    ]);
    for (const item of cart.items) {
      expect(item).toMatchObject({
        available: false,
        editable: true,
        maxQuantity: 2,
      });
      expect(item.message).toContain("Only 5 in stock across your choices");
    }
    expect(cart.subtotal).toBe(0);
  });

  it("lowers each line's maximum by what the other line holds", () => {
    const cart = buildCartView("cart-1", [
      customisedItem({ quantity: 2 }, { stock: 5 }),
      customisedItem(
        { id: "item-2", quantity: 1, choices: { ...choices, colour: "Blue" } },
        { stock: 5 },
      ),
    ]);
    expect(cart.items.map(({ maxQuantity }) => maxQuantity)).toEqual([4, 3]);
    expect(cart.items.every(({ available }) => available)).toBe(true);
  });
});
