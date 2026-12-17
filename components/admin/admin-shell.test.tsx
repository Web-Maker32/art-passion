import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { nav } = vi.hoisted(() => ({ nav: { pathname: "/admin/orders" } }));

vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
}));
vi.mock("@/actions/admin-login", () => ({ adminLogout: vi.fn() }));

import {
  adminBreadcrumbs,
  badgeText,
  isActiveAdminLink,
  SIDEBAR_STORAGE_KEY,
} from "@/components/admin/admin-nav";
import { AdminHeader } from "@/components/admin/admin-header";
import { AdminSidebarNav } from "@/components/admin/admin-sidebar";

beforeEach(() => {
  nav.pathname = "/admin/orders";
  localStorage.clear();
  delete document.documentElement.dataset.adminSidebar;
});

afterEach(() => {
  cleanup();
});

describe("admin navigation helpers", () => {
  it("matches a section and its pages, but not a look-alike path", () => {
    expect(isActiveAdminLink("/admin", "/admin")).toBe(true);
    expect(isActiveAdminLink("/admin", "/admin/orders")).toBe(false);
    expect(isActiveAdminLink("/admin/orders", "/admin/orders/AP-1")).toBe(true);
    expect(isActiveAdminLink("/admin/orders", "/admin/ordersx")).toBe(false);
  });

  it("builds breadcrumbs for lists, details and the new product page", () => {
    expect(adminBreadcrumbs("/admin")).toEqual([
      { label: "Admin", href: "/admin" },
      { label: "Dashboard" },
    ]);
    expect(adminBreadcrumbs("/admin/requests/r1")).toEqual([
      { label: "Admin", href: "/admin" },
      { label: "Custom requests", href: "/admin/requests" },
      { label: "Request details" },
    ]);
    expect(adminBreadcrumbs("/admin/products/new").at(-1)).toEqual({
      label: "New product",
    });
  });

  it("caps badge text at 9+", () => {
    expect(badgeText(3)).toBe("3");
    expect(badgeText(12)).toBe("9+");
  });
});

describe("AdminSidebarNav", () => {
  it("groups the links and marks the current page", () => {
    render(<AdminSidebarNav counts={{ pendingOrders: 0, newRequests: 0 }} />);
    for (const group of ["Overview", "Sales", "Catalogue"]) {
      expect(screen.getByRole("list", { name: group })).toBeInTheDocument();
    }
    const sales = screen.getByRole("list", { name: "Sales" });
    expect(within(sales).getByRole("link", { name: "Orders" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(
      within(sales).getByRole("link", { name: "Custom requests" }),
    ).not.toHaveAttribute("aria-current");
  });

  it("hides count badges at zero", () => {
    render(<AdminSidebarNav counts={{ pendingOrders: 0, newRequests: 0 }} />);
    expect(screen.queryByTestId("count-badge")).toBeNull();
  });

  it("shows badges for pending orders and new requests, read out in words", () => {
    render(<AdminSidebarNav counts={{ pendingOrders: 3, newRequests: 14 }} />);
    expect(
      screen.getByRole("link", { name: "Orders, 3 pending" }),
    ).toBeInTheDocument();
    const requests = screen.getByRole("link", {
      name: "Custom requests, 14 new",
    });
    expect(within(requests).getByText("9+")).toBeInTheDocument();
  });

  it("ends with the shop name, the owner label, View store and Log out", () => {
    render(<AdminSidebarNav counts={{ pendingOrders: 0, newRequests: 0 }} />);
    expect(screen.getByText("Owner")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View store" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.getByRole("button", { name: "Log out" })).toBeInTheDocument();
  });
});

describe("collapsible sidebar", () => {
  it("collapses to a rail, keeps link names for screen readers and remembers it", () => {
    render(<AdminHeader newRequestCount={1} pendingCount={2} />);
    const sidebar = screen.getByRole("complementary", { name: "Sidebar" });
    fireEvent.click(
      within(sidebar).getByRole("button", { name: "Collapse sidebar" }),
    );

    expect(document.documentElement.dataset.adminSidebar).toBe("collapsed");
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe("collapsed");
    const expand = within(sidebar).getByRole("button", {
      name: "Expand sidebar",
    });
    expect(expand).toHaveAttribute("aria-expanded", "false");
    // Labels are visually hidden, not removed, and show as a tooltip.
    const orders = within(sidebar).getByRole("link", {
      name: "Orders, 2 pending",
    });
    expect(orders).toHaveAttribute("title", "Orders");

    fireEvent.click(expand);
    expect(document.documentElement.dataset.adminSidebar).toBeUndefined();
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe("expanded");
  });

  it("starts collapsed when that was the last choice", async () => {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, "collapsed");
    render(<AdminHeader pendingCount={0} />);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Expand sidebar" }),
      ).toBeInTheDocument(),
    );
  });
});

describe("mobile drawer", () => {
  it("opens with a close button and closes after a link is tapped", async () => {
    render(<AdminHeader newRequestCount={0} pendingCount={0} />);
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    const drawer = await screen.findByRole("dialog", {
      name: "Admin navigation",
    });
    expect(
      within(drawer).getByRole("navigation", {
        name: "Mobile admin navigation",
      }),
    ).toBeInTheDocument();
    expect(
      within(drawer).getByRole("button", { name: "Close" }),
    ).toBeInTheDocument();

    fireEvent.click(within(drawer).getByRole("link", { name: "Products" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Admin navigation" }),
      ).toBeNull(),
    );
  });

  it("closes with its close button", async () => {
    render(<AdminHeader pendingCount={0} />);
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    const drawer = await screen.findByRole("dialog", {
      name: "Admin navigation",
    });
    fireEvent.click(within(drawer).getByRole("button", { name: "Close" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Admin navigation" }),
      ).toBeNull(),
    );
  });
});

describe("header", () => {
  it("shows breadcrumbs with the current page marked", () => {
    nav.pathname = "/admin/orders/AP-2026-0001";
    render(<AdminHeader pendingCount={0} />);
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(
      within(crumbs).getByRole("link", { name: "Orders" }),
    ).toHaveAttribute("href", "/admin/orders");
    expect(within(crumbs).getByText("Order details")).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("searches the orders list with the existing filter", () => {
    render(<AdminHeader pendingCount={0} searchMaxLength={64} />);
    const input = screen.getByLabelText(
      "Search orders by order number, name or phone",
    );
    expect(input).toHaveAttribute("name", "search");
    expect(input).toHaveAttribute("maxlength", "64");
    expect(input.closest("form")).toHaveAttribute("action", "/admin/orders");
  });

  it("shows menu and search as two separate 40px buttons on phones", () => {
    render(<AdminHeader newRequestCount={1} pendingCount={2} />);
    const menu = screen.getByRole("button", { name: "Open menu" });
    const search = screen.getByRole("button", { name: "Search orders" });
    expect(menu).not.toBe(search);
    expect(menu.contains(search)).toBe(false);
    expect(search.contains(menu)).toBe(false);
    for (const button of [menu, search]) {
      expect(button).toHaveClass("size-10");
    }
    // The pending dot is positioned inside the menu button, not the header.
    expect(menu).toHaveClass("relative");
    expect(menu.querySelector(".bg-gold")).not.toBeNull();
  });

  it("opens the order search from its button and focuses the field", async () => {
    render(<AdminHeader pendingCount={0} />);
    fireEvent.click(screen.getByRole("button", { name: "Search orders" }));
    const input = screen.getByLabelText(
      "Search orders by order number, name or phone",
    );
    await waitFor(() => expect(input).toHaveFocus());
    expect(
      screen.getByRole("button", { name: "Search orders" }),
    ).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByRole("button", { name: "Close search" })).toBeNull();
  });

  it("shows one new product control: icon-only on phones, text from 640px", () => {
    render(<AdminHeader pendingCount={0} />);
    const links = screen.getAllByRole("link", { name: "New product" });
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveClass("size-10", "sm:w-auto");
    expect(within(links[0]).getByText("New product")).toHaveClass(
      "hidden",
      "sm:inline",
    );
  });

  it("keeps the search field behind its button until 1024px", () => {
    render(<AdminHeader pendingCount={0} />);
    expect(screen.getByRole("button", { name: "Search orders" })).toHaveClass(
      "lg:hidden",
    );
    expect(screen.getByRole("search")).toHaveClass("hidden", "lg:flex");
  });

  it("truncates long breadcrumb links instead of overlapping them", () => {
    nav.pathname = "/admin/orders/AP-2026-0001";
    render(<AdminHeader pendingCount={0} />);
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByText("Orders")).toHaveClass("truncate");
  });

  it("moves the theme toggle into the account menu on phones", () => {
    render(<AdminHeader pendingCount={0} />);
    const headerToggle = screen.getByRole("button", {
      name: "Toggle color theme",
    });
    expect(headerToggle).toHaveClass("hidden", "sm:inline-flex");
    const account = screen.getByRole("menu", { name: "Account" });
    const menuToggle = within(account).getByRole("menuitem", {
      name: "Toggle color theme",
    });
    expect(menuToggle).toHaveClass("sm:hidden");
  });

  it("expands the search from an icon on phones", () => {
    render(<AdminHeader pendingCount={0} />);
    const open = screen.getByRole("button", { name: "Search orders" });
    expect(open).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(open);
    expect(
      screen.getByRole("button", { name: "Close search" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close search" }));
    expect(
      screen.getByRole("button", { name: "Search orders" }),
    ).toHaveAttribute("aria-expanded", "false");
  });

  it("links the notifications to pending orders and new requests", () => {
    render(<AdminHeader newRequestCount={4} pendingCount={2} />);
    const menu = screen.getByRole("menu", {
      name: "Notifications: 2 pending orders, 4 new requests",
    });
    expect(
      within(menu).getByRole("menuitem", { name: /Pending orders/ }),
    ).toHaveAttribute("href", "/admin/orders?status=PENDING");
    expect(
      within(menu).getByRole("menuitem", { name: /New custom requests/ }),
    ).toHaveAttribute("href", "/admin/requests?status=NEW");
  });

  it("uses the singular for one pending order or request", () => {
    render(<AdminHeader newRequestCount={1} pendingCount={1} />);
    expect(
      screen.getByRole("menu", {
        name: "Notifications: 1 pending order, 1 new request",
      }),
    ).toBeInTheDocument();
  });

  it("says when nothing is waiting", () => {
    render(<AdminHeader newRequestCount={0} pendingCount={0} />);
    expect(
      screen.getByRole("menu", { name: "Notifications: nothing waiting" }),
    ).toBeInTheDocument();
  });

  it("has a new product action and an account menu with View store and Log out", () => {
    render(<AdminHeader pendingCount={0} />);
    expect(screen.getByRole("link", { name: "New product" })).toHaveAttribute(
      "href",
      "/admin/products/new",
    );
    const account = screen.getByRole("menu", { name: "Account" });
    expect(
      within(account).getByRole("menuitem", { name: "View store" }),
    ).toHaveAttribute("href", "/");
    expect(
      within(account).getByRole("menuitem", { name: "Log out" }),
    ).toBeInTheDocument();
  });
});
