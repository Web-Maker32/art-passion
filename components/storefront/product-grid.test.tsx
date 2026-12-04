import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ProductGrid } from "@/components/storefront/product-grid";

afterEach(() => {
  cleanup();
});

describe("ProductGrid empty state", () => {
  it("links to the shop by default", () => {
    render(<ProductGrid products={[]} />);
    expect(
      screen.getByRole("link", { name: "Explore the shop" }),
    ).toHaveAttribute("href", "/products");
  });

  it("uses the next action the page gives it", () => {
    render(
      <ProductGrid
        emptyAction={{ href: "/custom-order", label: "Request a custom order" }}
        products={[]}
      />,
    );
    expect(
      screen.getByRole("link", { name: "Request a custom order" }),
    ).toHaveAttribute("href", "/custom-order");
    expect(screen.queryByRole("link", { name: "Explore the shop" })).toBeNull();
  });
});
