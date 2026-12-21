import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { logOut } = vi.hoisted(() => ({ logOut: vi.fn() }));

vi.mock("@/actions/customer-auth", () => ({ logOut }));
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }));

import { MobileNav } from "@/components/storefront/mobile-nav";

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(cleanup);

async function openMenu() {
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Open navigation menu" }));
  const dialog = await screen.findByRole("dialog");
  return { user, menu: within(dialog) };
}

describe("MobileNav", () => {
  it("shows Log in and Sign up under search when logged out", async () => {
    render(<MobileNav account={null} />);
    const { menu } = await openMenu();

    const links = menu.getAllByRole("link").map((link) => link.textContent);
    expect(links.slice(0, 3)).toEqual(["Search products", "Log in", "Sign up"]);
    expect(menu.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
    expect(
      menu.getByRole("link", { name: "Log in" }).querySelector("svg.lucide-circle-user-round"),
    ).not.toBeNull();
    expect(menu.getByRole("link", { name: "Sign up" })).toHaveAttribute("href", "/signup");
    expect(menu.queryByText(/^Hi,/)).not.toBeInTheDocument();
  });

  it("greets a logged-in customer and offers account, orders and log out", async () => {
    render(<MobileNav account={{ name: "Ayesha Khan" }} />);
    const { user, menu } = await openMenu();

    expect(menu.getByText("Hi, Ayesha")).toBeInTheDocument();
    expect(menu.getByText("A")).toHaveAttribute("data-slot", "account-avatar");
    expect(menu.queryByRole("link", { name: "Log in" })).not.toBeInTheDocument();
    expect(menu.getByRole("link", { name: "My account" })).toHaveAttribute(
      "href",
      "/account?tab=details",
    );
    expect(menu.getByRole("link", { name: "My orders" })).toHaveAttribute("href", "/account");

    await user.click(menu.getByRole("button", { name: "Log out" }));
    await waitFor(() => expect(logOut).toHaveBeenCalledTimes(1));
  });

  it("shows neither while the account is still loading", async () => {
    render(<MobileNav />);
    const { menu } = await openMenu();

    expect(menu.queryByRole("link", { name: "Log in" })).not.toBeInTheDocument();
    expect(menu.queryByText(/^Hi,/)).not.toBeInTheDocument();
  });

  it("keeps the title clear of the close button", async () => {
    render(<MobileNav account={null} />);
    const { menu } = await openMenu();
    const title = menu.getByRole("heading", { name: "Explore Art Passion" });
    // The 44px close button sits 12px from the right edge (sheet.tsx), so the
    // header reserves 64px on the right; the title wraps on narrow phones.
    expect(title.closest('[data-slot="sheet-header"]')).toHaveClass("pr-16");
    expect(title).toHaveClass("text-balance");
    expect(menu.getByRole("button", { name: "Close" })).toHaveClass("top-3", "right-3", "size-11");
  });

  it("shows Go to admin only for the owner's account", async () => {
    const { unmount } = render(<MobileNav account={{ name: "Ayesha Khan" }} />);
    let { menu } = await openMenu();
    expect(menu.queryByRole("link", { name: "Go to admin" })).not.toBeInTheDocument();
    unmount();

    render(<MobileNav account={{ name: "Owner", showAdminLink: true }} />);
    ({ menu } = await openMenu());
    expect(menu.getByRole("link", { name: "Go to admin" })).toHaveAttribute("href", "/admin");
  });
});
