import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/actions/cart", () => ({ addToCart: vi.fn() }));

import { ProductPurchasePanel } from "@/components/storefront/product-purchase-panel";

const variant = { id: "variant-1", label: "Large", price: 1800, stock: 3 };

function panel(variants: (typeof variant)[]) {
  return (
    <ProductPurchasePanel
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
