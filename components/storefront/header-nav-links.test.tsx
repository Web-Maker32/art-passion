import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { pathname } = vi.hoisted(() => ({ pathname: { current: "/products/felt-book" } }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.current }));

import { HeaderNavLinks } from "@/components/storefront/header-nav-links";

afterEach(cleanup);

describe("HeaderNavLinks", () => {
  it("marks the section the visitor is in", () => {
    render(<HeaderNavLinks />);
    expect(screen.getByRole("link", { name: "Shop" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
  });

  it("is the only part of the header that reads the path", () => {
    // A usePathname() in the header itself would re-render the cart, account
    // menu, mobile menu and welcome popup on every link click.
    const header = readFileSync(
      join(process.cwd(), "components/storefront/site-header-presentation.tsx"),
      "utf8",
    );
    expect(header).not.toMatch(/usePathname/);
    expect(header).toMatch(/<HeaderNavLinks \/>/);
  });
});
