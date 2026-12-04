import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminRouteError } from "@/components/admin/admin-route-error";
import {
  AdminDetailPageSkeleton,
  AdminFormPageSkeleton,
  AdminListPageSkeleton,
} from "@/components/admin/admin-skeleton";
import { CustomRequestCard } from "@/components/admin/custom-request-card";
import { GiftWrapBlock } from "@/components/admin/gift-wrap-block";
import { LaunchChecklistCard } from "@/components/admin/launch-checklist";

afterEach(() => {
  cleanup();
});

describe("AdminRouteError", () => {
  it("names what failed, retries, and links back", () => {
    const retry = vi.fn();
    render(
      <AdminRouteError
        backHref="/admin/orders"
        backLabel="Back to orders"
        retry={retry}
        what="this order"
      />,
    );
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("We couldn’t load this order");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("link", { name: "Back to orders" })).toHaveAttribute(
      "href",
      "/admin/orders",
    );
  });
});

describe("admin page skeletons", () => {
  it.each([
    ["list", AdminListPageSkeleton],
    ["detail", AdminDetailPageSkeleton],
    ["form", AdminFormPageSkeleton],
  ] as const)("the %s skeleton announces that it is loading", (_kind, Skeleton) => {
    render(<Skeleton label="Loading orders" />);
    const status = screen.getByRole("status", { name: "Loading orders" });
    expect(status).toHaveAttribute("aria-busy", "true");
  });
});

describe("GiftWrapBlock", () => {
  it("is not shown for an order without gift wrapping or a message", () => {
    const { container } = render(
      <GiftWrapBlock giftNote={null} giftWrap={false} giftWrapFee={0} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the fee and the gift message as plain text", () => {
    render(
      <GiftWrapBlock
        giftNote={"Happy birthday <b>Zara</b>\nLove, Mum"}
        giftWrap
        giftWrapFee={100}
      />,
    );
    const block = screen.getByRole("region", { name: "Gift wrapping" });
    expect(block).toHaveTextContent("Yes, wrap this order");
    expect(block).toHaveTextContent(/Rs\s?100, included in the total/);
    expect(block).toHaveTextContent("Happy birthday <b>Zara</b>");
    expect(block.querySelector("b")).toBeNull();
  });

  it("shows a gift message on an order without wrapping", () => {
    render(<GiftWrapBlock giftNote="For you" giftWrap={false} giftWrapFee={0} />);
    const block = screen.getByRole("region", { name: "Gift wrapping" });
    expect(block).toHaveTextContent("Gift wrapNo");
    expect(block).toHaveTextContent("FeeNone");
    expect(block).toHaveTextContent("For you");
  });
});

describe("LaunchChecklistCard", () => {
  const items = [
    { id: "city", label: "Shop city added", done: true },
    {
      id: "legal-review",
      label: "Owner has read and approved the policy text. This is not legal advice.",
      done: false,
    },
    { id: "samples", label: "Sample products removed", done: false },
  ];

  it("shows progress and lists unfinished items first, with where to fix them", () => {
    render(<LaunchChecklistCard draftCount={2} items={items} />);
    const progress = screen.getByRole("progressbar", { name: "Launch readiness" });
    expect(progress).toHaveAttribute("aria-valuenow", "1");
    expect(progress).toHaveAttribute("aria-valuemax", "3");

    const rows = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Owner has read and approved");
    expect(rows[0]).toHaveTextContent("still to do");
    expect(rows[0]).toHaveTextContent("lib/content/legal.ts");
    expect(rows[2]).toHaveTextContent("Shop city added — done");
    expect(screen.getByRole("link", { name: "Review samples" })).toBeInTheDocument();
    expect(screen.getByText(/2 draft products/)).toBeInTheDocument();
  });
});

describe("CustomRequestCard", () => {
  const row = {
    id: "r1",
    createdAt: new Date("2026-12-03T05:00:00Z"),
    reference: "CR-2026-ABCDEF",
    status: "NEW" as const,
    customerName: "Ayesha Khan",
    customerPhone: "+923001234567",
    itemIdea: "Felt name banner",
    quantity: 2,
    neededBy: null,
    ownerNotifiedAt: null,
    _count: { images: 2 },
  };

  it("offers a WhatsApp reply and opening the request, with the photo count", () => {
    render(<CustomRequestCard row={row} />);
    const reply = screen.getByRole("link", {
      name: "Reply to Ayesha Khan on WhatsApp",
    });
    expect(reply.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/923001234567\?text=/);
    expect(decodeURIComponent(reply.getAttribute("href")!)).toContain(
      "CR-2026-ABCDEF",
    );
    expect(
      screen.getByRole("link", { name: "Open request CR-2026-ABCDEF" }),
    ).toHaveAttribute("href", "/admin/requests/r1");
    expect(screen.getByText("2 photos")).toBeInTheDocument();
    expect(screen.getByText("Email not confirmed")).toBeInTheDocument();
  });
});
