import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { addItemMock } = vi.hoisted(() => ({ addItemMock: vi.fn() }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/cart", async () => {
  const { emptyCartView } = await import("@/lib/cart-types");
  return {
    addItem: addItemMock,
    clearCart: vi.fn(),
    getCart: vi.fn(async () => emptyCartView()),
    removeItem: vi.fn(),
    updateItem: vi.fn(),
  };
});
vi.mock("@/lib/rate-limit", () => ({
  consumeRateLimit: vi.fn(async () => ({
    allowed: true,
    remaining: 4,
    resetAtMs: 0,
    retryAfterSeconds: 0,
    backend: "memory" as const,
  })),
}));

import { addToCart } from "@/actions/cart";
import { emptyCartView } from "@/lib/cart-types";

const choices = {
  colour: "Red",
  items: [{ name: "Bag", swap: null }],
  extras: ["Card"],
  note: "Ali",
};
const input = { variantId: "variant-1", quantity: 1 };

beforeEach(() => {
  vi.clearAllMocks();
  addItemMock.mockResolvedValue({
    ok: true,
    message: "Added to cart.",
    cart: emptyCartView(),
  });
});

describe("addToCart choices", () => {
  it("passes valid choices on", async () => {
    expect((await addToCart({ ...input, choices })).ok).toBe(true);
    expect(addItemMock).toHaveBeenCalledWith("variant-1", 1, choices);
  });

  it("adds a standard item without choices", async () => {
    await addToCart(input);
    expect(addItemMock).toHaveBeenCalledWith("variant-1", 1, undefined);
  });

  it.each([
    ["a price", { ...choices, price: 1 }],
    ["a price on an item", { ...choices, items: [{ name: "Bag", swap: null, price: 1 }] }],
    ["a price on an extra", { ...choices, extras: [{ name: "Card", price: 0 }] }],
    ["a line break in the note", { ...choices, note: "Ali\nKhan" }],
    ["a direction override in the note", { ...choices, note: "Ali\u202EKhan" }],
    ["a note that is too long", { ...choices, note: "x".repeat(101) }],
  ])("refuses choices with %s before touching the cart", async (_name, bad) => {
    const result = await addToCart({ ...input, choices: bad });
    expect(result.ok).toBe(false);
    expect(result.message).toContain("Check your Customise choices");
    expect(addItemMock).not.toHaveBeenCalled();
  });

  it("refuses a price beside the choices", async () => {
    expect((await addToCart({ ...input, choices, unitPrice: 1 })).ok).toBe(
      false,
    );
    expect(addItemMock).not.toHaveBeenCalled();
  });
});
