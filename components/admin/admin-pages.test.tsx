import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/image", () => ({
  default: (props: { alt: string; src: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={props.alt} src={props.src} />
  ),
}));

import { OrdersChart } from "@/components/admin/orders-chart";
import { LaunchChecklistCard } from "@/components/admin/launch-checklist";
import {
  buildOrderTimeline,
  OrderStatusTimeline,
} from "@/components/admin/order-status-timeline";
import { ItemThumbnail } from "@/components/admin/item-thumbnail";
import { StatCard } from "@/components/admin/stat-card";
import { GiftWrapBlock } from "@/components/admin/gift-wrap-block";
import { CustomRequestCard } from "@/components/admin/custom-request-card";
import type { DashboardSalesBucket } from "@/lib/queries/admin-dashboard";

afterEach(() => cleanup());

function buckets(revenues: number[]): DashboardSalesBucket[] {
  return revenues.map((revenue, index) => ({
    date: `2026-11-${String(index + 1).padStart(2, "0")}`,
    label: `${index + 1} Nov`,
    day: `${index + 1}`,
    start: new Date(0),
    count: revenue > 0 ? 1 : 0,
    revenue,
  })) as DashboardSalesBucket[];
}

describe("14-day sales chart", () => {
  it("draws one SVG bar per day with a text summary", () => {
    const days = buckets([0, 1200, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3000, 1800]);
    render(<OrdersChart buckets={days} />);
    expect(screen.getAllByTestId("sales-bar")).toHaveLength(14);
    const chart = screen.getByRole("img");
    expect(chart.tagName.toLowerCase()).toBe("svg");
    expect(chart).toHaveAccessibleName(/Rs\s6,000 in sales from 3 orders/);
  });

  it("offers the same figures as a table", () => {
    render(<OrdersChart buckets={buckets([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 500, 1200])} />);
    expect(screen.getByText("Show as table")).toBeInTheDocument();
    const table = screen.getByRole("table", { hidden: true });
    const rows = within(table).getAllByRole("row", { hidden: true });
    expect(rows).toHaveLength(15);
    expect(rows[14]).toHaveTextContent("14 Nov (today)");
    expect(rows[14]).toHaveTextContent(/Rs\s1,200/);
  });

  it("shows an empty state when there were no orders", () => {
    render(<OrdersChart buckets={buckets(Array(14).fill(0))} />);
    expect(screen.getByText("No orders in the last 14 days")).toBeInTheDocument();
    expect(screen.queryByTestId("sales-bar")).toBeNull();
  });
});

describe("launch checklist", () => {
  const items = [
    { id: "content", label: "Site content final", done: true },
    { id: "legal-review", label: "Policy approved", done: false },
  ] as never;

  it("stays open while something is still to do", () => {
    render(<LaunchChecklistCard items={items} />);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
    expect(screen.queryByTestId("launch-checklist-complete")).toBeNull();
  });

  it("folds away once everything is ready", () => {
    const done = [
      { id: "content", label: "Site content final", done: true },
      { id: "legal-review", label: "Policy approved", done: true },
    ] as never;
    render(<LaunchChecklistCard items={done} />);
    const details = screen.getByTestId("launch-checklist-complete");
    expect(details.tagName.toLowerCase()).toBe("details");
    expect(details).not.toHaveAttribute("open");
    expect(screen.getByText("All 2 ready")).toBeInTheDocument();
  });
});

describe("order status timeline", () => {
  const base = {
    createdAt: new Date("2026-12-03T05:40:00Z"),
    paymentReportedAt: null,
    paidAt: null,
    shippedAt: null,
    deliveredAt: null,
  };

  it("marks placed as done and payment reported as next for a new order", () => {
    const steps = buildOrderTimeline({ ...base, status: "PENDING" });
    expect(steps.map((step) => step.state)).toEqual([
      "done",
      "current",
      "upcoming",
      "upcoming",
      "upcoming",
    ]);
  });

  it("counts steps the status has passed even without a recorded date", () => {
    const steps = buildOrderTimeline({ ...base, status: "SHIPPED" });
    expect(steps.map((step) => step.state)).toEqual([
      "done",
      "done",
      "done",
      "done",
      "current",
    ]);
  });

  it("shows text states, not colour alone, and a cancelled note", () => {
    render(
      <OrderStatusTimeline
        order={{ ...base, status: "CANCELLED", cancelledAt: new Date("2026-12-04T05:40:00Z") }}
      />,
    );
    const progress = screen.getByRole("list", { name: "Order progress" });
    expect(within(progress).getByText(/Placed/).closest("li")).toHaveTextContent("Done");
    expect(within(progress).getByText(/Delivered/).closest("li")).toHaveTextContent(
      "Skipped",
    );
    expect(screen.getByText(/Cancelled/)).toHaveTextContent("4 Dec, 10:40 am");
  });
});

describe("item thumbnail", () => {
  it("uses a neutral placeholder without a real image", () => {
    render(<ItemThumbnail alt="Mug" url="https://placehold.co/600x600" />);
    expect(screen.getByTestId("thumbnail-placeholder")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("shows the image with its alt text", () => {
    render(<ItemThumbnail alt="Blue mug" url="https://res.cloudinary.com/x/mug.jpg" />);
    expect(screen.getByRole("img", { name: "Blue mug" })).toBeInTheDocument();
  });
});

describe("stat card", () => {
  it("links to its filter when given an href", () => {
    render(<StatCard href="/admin/orders?status=PENDING" label="Pending orders" value={3} />);
    expect(screen.getByRole("link")).toHaveAttribute("href", "/admin/orders?status=PENDING");
  });
});


describe("gift wrapping on custom requests in admin", () => {
  it("shows the request's gift choice with the fee to add to the quote", () => {
    render(
      <GiftWrapBlock for="request" giftNote="Love from Ammi" giftWrap giftWrapFee={100} />,
    );
    expect(screen.getByText("Yes, wrap it")).toBeInTheDocument();
    expect(screen.getByText(/Rs\s100, add it to the quote/)).toBeInTheDocument();
    expect(screen.getByText("Love from Ammi")).toBeInTheDocument();
  });

  it("keeps the order wording for orders", () => {
    render(<GiftWrapBlock giftNote={null} giftWrap giftWrapFee={100} />);
    expect(screen.getByText(/Rs\s100, included in the total/)).toBeInTheDocument();
  });

  it("shows nothing when there is no gift wrapping or message", () => {
    const { container } = render(
      <GiftWrapBlock for="request" giftNote={null} giftWrap={false} giftWrapFee={100} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  const row = {
    id: "r1",
    createdAt: new Date("2026-12-03T05:00:00Z"),
    reference: "CR-2026-ABCDEF",
    status: "NEW" as const,
    customerName: "Ayesha Khan",
    customerPhone: "+923001234567",
    itemIdea: "Felt name banner",
    quantity: 1,
    neededBy: null,
    ownerNotifiedAt: new Date(),
    _count: { images: 0 },
  };

  it("marks a request card that wants gift wrapping", () => {
    render(<CustomRequestCard row={{ ...row, giftWrap: true }} />);
    expect(screen.getByText("Gift wrap")).toBeInTheDocument();
  });

  it("shows no gift label otherwise", () => {
    render(<CustomRequestCard row={row} />);
    expect(screen.queryByText("Gift wrap")).toBeNull();
  });
});
