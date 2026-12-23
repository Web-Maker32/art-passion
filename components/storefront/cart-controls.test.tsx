import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const { updateCartItem, refresh } = vi.hoisted(() => ({
  updateCartItem: vi.fn(async () => ({ ok: true, message: "Cart updated." })),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/actions/cart", () => ({
  updateCartItem,
  removeCartItem: vi.fn(),
  clearCartAction: vi.fn(),
}));

import { CartItemControls } from "@/components/storefront/cart-controls";

function controls(priceChanged: boolean) {
  return (
    <CartItemControls
      available
      editable
      itemId="item-1"
      maxQuantity={1}
      priceChanged={priceChanged}
      productTitle="Felt set"
      quantity={1}
      variantLabel="Small, Colour: Red"
    />
  );
}

describe("CartItemControls", () => {
  afterEach(cleanup);

  it("accepts a new price even when the quantity cannot change", async () => {
    render(controls(true));
    expect(
      screen.getByRole("button", { name: /increase quantity/i }),
    ).toBeDisabled();

    await userEvent.click(
      screen.getByRole("button", { name: /accept new price of felt set/i }),
    );

    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(updateCartItem).toHaveBeenCalledWith({
      itemId: "item-1",
      quantity: 1,
    });
  });

  it("names the line it removes and hides the price button otherwise", () => {
    render(controls(false));
    expect(
      screen.getByRole("button", {
        name: "Remove Felt set, Small, Colour: Red",
      }),
    ).toBeEnabled();
    expect(screen.queryByText("Accept new price")).toBeNull();
  });
});
