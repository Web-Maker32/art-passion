import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StatusTabs } from "@/components/admin/status-tabs";
import { MiniCart } from "@/components/storefront/mini-cart";
import { emptyCartView } from "@/lib/cart-types";

afterEach(cleanup);

// jsdom has no ResizeObserver; the status tabs use one for their overflow hint.
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

describe("count labels use the singular for one", () => {
  it("names the cart button with 1 item / 2 items", () => {
    const { unmount } = render(
      <MiniCart cart={{ ...emptyCartView(), itemCount: 1 }} deliveryFee={0} freeDeliveryThreshold={5000} />,
    );
    expect(screen.getByRole("button", { name: "Shopping cart, 1 item" })).toBeInTheDocument();
    unmount();

    render(<MiniCart cart={{ ...emptyCartView(), itemCount: 2 }} deliveryFee={0} freeDeliveryThreshold={5000} />);
    expect(screen.getByRole("button", { name: "Shopping cart, 2 items" })).toBeInTheDocument();
  });

  it("reads status tab counts as 1 request / 3 requests", () => {
    render(
      <StatusTabs
        ariaLabel="Filter requests by status"
        itemNoun="request"
        tabs={[
          { value: "NEW", href: "?status=NEW", label: "New", count: 1, active: true },
          { value: "ALL", href: "?", label: "All", count: 3, active: false },
        ]}
      />,
    );
    expect(screen.getByRole("link", { name: /New\s*1\s*request$/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /All\s*3\s*requests$/ })).toBeInTheDocument();
  });
});
