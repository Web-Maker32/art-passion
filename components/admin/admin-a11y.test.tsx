import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";

vi.mock("server-only", () => ({}));
vi.mock("next-themes", () => ({
  useTheme: () => ({ theme: "light", resolvedTheme: "light", setTheme: vi.fn() }),
}));

import { Toaster } from "@/components/ui/sonner";
import { OrderStatusBadge } from "@/components/admin/order-status-badge";
import { RequestStatusBadge } from "@/components/admin/request-status-badge";
import { RelativeTime } from "@/components/admin/relative-time";
import {
  UNSAVED_CHANGES_MESSAGE,
  useUnsavedChangesWarning,
} from "@/components/admin/use-unsaved-changes";
import { metadata as adminMetadata } from "@/app/admin/layout";
import AdminLoginError from "@/app/admin/login/error";
import AdminLoginLoading from "@/app/admin/login/loading";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("shared status pill", () => {
  const orderStatuses = [
    ["PENDING", "Pending"],
    ["PAID", "Paid"],
    ["PROCESSING", "Processing"],
    ["SHIPPED", "Shipped"],
    ["DELIVERED", "Delivered"],
    ["CANCELLED", "Cancelled"],
    ["REFUNDED", "Refunded"],
  ] as const;

  it.each(orderStatuses)("shows the order status %s as the word %s", (status, label) => {
    render(<OrderStatusBadge status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  const requestStatuses = [
    ["NEW", "New"],
    ["CONTACTED", "Contacted"],
    ["ACCEPTED", "Accepted"],
    ["DECLINED", "Declined"],
    ["COMPLETED", "Completed"],
  ] as const;

  it.each(requestStatuses)(
    "shows the request status %s as the word %s on the same pill",
    (status, label) => {
      const { container } = render(<RequestStatusBadge status={status} />);
      expect(screen.getByText(label)).toBeInTheDocument();
      // Same markup as order pills: a decorative dot plus the text label.
      const pill = container.firstElementChild!;
      expect(pill.className).toContain("rounded-full");
      expect(pill.querySelector('[aria-hidden="true"]')).not.toBeNull();
    },
  );
});

describe("toasts", () => {
  it("announces save, delete and status messages to screen readers", async () => {
    render(<Toaster />);
    act(() => {
      toast.success("Product saved.");
    });
    const message = await screen.findByText("Product saved.");
    expect(message.closest("[aria-live]")).toHaveAttribute("aria-live", "polite");

    act(() => {
      toast.error("Could not delete the category.");
    });
    expect(await screen.findByText("Could not delete the category.")).toBeInTheDocument();
  });
});

function DirtyForm({ dirty }: { dirty: boolean }) {
  useUnsavedChangesWarning(dirty);
  return (
    <>
      {/* A plain anchor: the guard works on any link, Next.js or not. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/admin/orders">Orders</a>
      <a href="https://example.com/" target="_blank" rel="noreferrer">
        Elsewhere
      </a>
    </>
  );
}

describe("unsaved changes warning", () => {
  it("asks before following an admin link and stays when the owner cancels", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<DirtyForm dirty />);
    const event = new MouseEvent("click", { bubbles: true, cancelable: true });
    screen.getByRole("link", { name: "Orders" }).dispatchEvent(event);
    expect(confirm).toHaveBeenCalledWith(UNSAVED_CHANGES_MESSAGE);
    expect(event.defaultPrevented).toBe(true);
  });

  it("lets the owner leave after confirming", () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<DirtyForm dirty />);
    const event = new MouseEvent("click", { bubbles: true, cancelable: true });
    screen.getByRole("link", { name: "Orders" }).dispatchEvent(event);
    // jsdom does not navigate; the guard just must not cancel the click.
    expect(event.defaultPrevented).toBe(false);
  });

  it("does not ask for links opening in a new tab", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<DirtyForm dirty />);
    fireEvent.click(screen.getByRole("link", { name: "Elsewhere" }));
    expect(confirm).not.toHaveBeenCalled();
  });

  it("prompts on reload or close only while there are changes", () => {
    const { rerender } = render(<DirtyForm dirty />);
    const dirtyEvent = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(dirtyEvent);
    expect(dirtyEvent.defaultPrevented).toBe(true);

    rerender(<DirtyForm dirty={false} />);
    const cleanEvent = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(cleanEvent);
    expect(cleanEvent.defaultPrevented).toBe(false);
  });

  it("stays quiet when nothing has changed", () => {
    const confirm = vi.spyOn(window, "confirm");
    render(<DirtyForm dirty={false} />);
    fireEvent.click(screen.getByRole("link", { name: "Orders" }));
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe("relative time", () => {
  it("shows '5m ago' with the exact Karachi time as tooltip and screen reader text", () => {
    const now = new Date("2026-12-03T05:45:00Z");
    render(<RelativeTime date={new Date("2026-12-03T05:40:00Z")} now={now} />);
    const time = screen.getByText("5m ago").closest("time")!;
    expect(time).toHaveAttribute("title", "3 Dec, 10:40 am");
    expect(time).toHaveAttribute("datetime", "2026-12-03T05:40:00.000Z");
    expect(time).toHaveTextContent("3 Dec, 10:40 am");
  });
});

describe("admin page titles", () => {
  it("names every admin tab '<Page> · Art Passion Admin' and keeps noindex", () => {
    expect(adminMetadata.title).toEqual({
      default: "Art Passion Admin",
      template: "%s · Art Passion Admin",
    });
    expect(adminMetadata.robots).toEqual({ index: false, follow: false });
  });
});

describe("sign-in route states", () => {
  it("shows a retry and a way back to the store when the page fails", () => {
    const retry = vi.fn();
    render(<AdminLoginError error={new Error("boom")} retry={retry} />);
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(retry).toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Back to store" })).toHaveAttribute("href", "/");
  });

  it("announces loading", () => {
    render(<AdminLoginLoading />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading sign-in");
  });
});
