import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DuplicatePaymentWarning } from "@/components/admin/duplicate-payment-warning";

afterEach(() => {
  cleanup();
});

describe("DuplicatePaymentWarning", () => {
  it("shows nothing when the ID is not used elsewhere", () => {
    const { container } = render(<DuplicatePaymentWarning orderNumbers={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("warns and links to the other order", () => {
    render(<DuplicatePaymentWarning orderNumbers={["AP-2026-0002"]} />);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("also used on another order");
    expect(
      within(alert).getByRole("link", { name: "AP-2026-0002" }),
    ).toHaveAttribute("href", "/admin/orders/AP-2026-0002");
  });

  it("lists every other order when there are several", () => {
    render(
      <DuplicatePaymentWarning
        orderNumbers={["AP-2026-0002", "AP-2026-0003"]}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("2 other orders");
    expect(screen.getAllByRole("link")).toHaveLength(2);
  });
});
