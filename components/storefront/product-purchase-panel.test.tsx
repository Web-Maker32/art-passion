import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/actions/cart", () => ({ addToCart: vi.fn() }));

import { addToCart } from "@/actions/cart";
import { ProductPurchasePanel } from "@/components/storefront/product-purchase-panel";
import { emptyCartView } from "@/lib/cart-types";
import type { CustomisationSetup } from "@/lib/customisation";

const variant = { id: "variant-1", label: "Large", price: 1800, stock: 3 };

function panel(
  variants: (typeof variant)[],
  customisation?: CustomisationSetup | null,
) {
  return (
    <ProductPurchasePanel
      customisation={customisation}
      leadTimeDays={0}
      madeToOrder={false}
      productTitle="Felt Rose Kit"
      productUrl="https://example.test/products/felt-rose-kit"
      variants={variants}
      whatsappNumber="0300-1234567"
    />
  );
}

function expectOneWhatsAppLink() {
  const links = screen.getAllByRole("link", { name: /whatsapp/i });
  expect(links).toHaveLength(1);
  expect(links[0]).toHaveTextContent("Ask about this product on WhatsApp");
  const url = new URL(links[0].getAttribute("href")!);
  expect(url.origin + url.pathname).toBe("https://wa.me/923001234567");
  return url.searchParams.get("text");
}

describe("ProductPurchasePanel WhatsApp button", () => {
  afterEach(() => {
    cleanup();
  });

  it("is shown for a product in stock", () => {
    render(panel([variant]));

    const message = expectOneWhatsAppLink();
    expect(message).toContain("Variant: Large.");
    expect(message).toContain("Quantity: 1.");
  });

  it("is shown when the product is out of stock", () => {
    render(panel([{ ...variant, stock: 0 }]));

    expect(screen.getByRole("button", { name: /add to cart/i })).toBeDisabled();
    expectOneWhatsAppLink();
  });

  it("is shown without variant details when there are no variants", () => {
    render(panel([]));

    const message = expectOneWhatsAppLink();
    expect(message).toContain("Felt Rose Kit");
    expect(message).not.toContain("Variant:");
    expect(message).not.toContain("Quantity:");
  });

  it("stays when a refresh removes the selected variant", () => {
    const { rerender } = render(panel([variant]));
    rerender(panel([{ ...variant, id: "variant-2" }]));

    expectOneWhatsAppLink();
  });
});

describe("ProductPurchasePanel custom order link", () => {
  afterEach(() => {
    cleanup();
  });

  const customLink = () =>
    screen.queryByRole("link", { name: "Request a custom order" });

  it("is offered when the selected option is out of stock", () => {
    render(panel([{ ...variant, stock: 0 }]));
    expect(customLink()).toHaveAttribute("href", "/custom-order");
  });

  it("is offered when the product has no variants left", () => {
    render(panel([]));
    expect(customLink()).toHaveAttribute("href", "/custom-order");
  });

  it("is not shown while the item can be added to the cart", () => {
    render(panel([variant]));
    expect(customLink()).toBeNull();
  });
});

describe("ProductPurchasePanel Customise section", () => {
  const setup: CustomisationSetup = {
    colours: ["Red", "Blue"],
    items: [{ name: "Cotton bag", removable: true, swaps: ["Gift box"] }],
    extras: [
      { name: "Greeting card", price: 150 },
      { name: "Ribbon", price: 0 },
    ],
    noteLabel: "Name to add",
  };

  beforeEach(() => {
    vi.mocked(addToCart).mockReset();
    vi.mocked(addToCart).mockResolvedValue({
      ok: true,
      message: "Added to cart.",
      cart: emptyCartView(),
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("is not shown when the product cannot be customised", () => {
    render(panel([variant], null));
    expect(screen.queryByText(/customise/i)).toBeNull();
  });

  it("updates the price as extras are ticked and unticked", async () => {
    const user = userEvent.setup();
    render(panel([variant], setup));
    expect(screen.getByText("Customise (optional)")).toBeInTheDocument();
    expect(screen.queryByText(/of extras/)).toBeNull();

    await user.click(screen.getByLabelText(/Greeting card/));
    const note = screen.getByText(/of extras/);
    expect(note).toHaveTextContent(/includes Rs\s150 of extras/);
    expect(note.parentElement).toHaveTextContent(/^Rs\s1,950/);

    await user.click(screen.getByLabelText(/Greeting card/));
    expect(screen.queryByText(/of extras/)).toBeNull();
  });

  it("sends only the names of the choices, never a price", async () => {
    const user = userEvent.setup();
    render(panel([variant], setup));

    await user.click(screen.getByLabelText("Red"));
    await user.selectOptions(
      screen.getByLabelText("Cotton bag"),
      "Swap for Gift box",
    );
    await user.click(screen.getByLabelText(/Greeting card/));
    await user.type(screen.getByLabelText("Name to add"), "Ali");
    await user.click(screen.getByRole("button", { name: /add to cart/i }));

    await waitFor(() => expect(addToCart).toHaveBeenCalledTimes(1));
    expect(vi.mocked(addToCart).mock.calls[0]?.[0]).toEqual({
      variantId: "variant-1",
      quantity: 1,
      choices: {
        colour: "Red",
        items: [{ name: "Cotton bag", swap: "Gift box" }],
        extras: ["Greeting card"],
        note: "Ali",
      },
    });
  });

  it("sends no choices key when nothing was chosen", async () => {
    const user = userEvent.setup();
    render(panel([variant], setup));
    await user.click(screen.getByRole("button", { name: /add to cart/i }));

    await waitFor(() => expect(addToCart).toHaveBeenCalledTimes(1));
    expect(vi.mocked(addToCart).mock.calls[0]?.[0]).not.toHaveProperty(
      "choices",
    );
  });
});
