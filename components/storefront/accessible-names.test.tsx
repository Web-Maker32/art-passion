import { cleanup, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/storefront/scroll-reveal", () => ({
  ScrollReveal: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

import { AuthField, PasswordField } from "@/components/account/auth-fields";
import { AuthShell } from "@/components/account/auth-shell";
import { ProductCard } from "@/components/storefront/product-card";
import { SiteFooter } from "@/components/storefront/site-footer";
import { TrackOrderForm } from "@/components/storefront/track-order-form";
import { siteConfig } from "@/lib/site-config";
import type { ProductCardData } from "@/lib/queries/products";

afterEach(cleanup);

const product = {
  id: "p1",
  title: "Felt book",
  slug: "felt-book",
  description: "",
  type: "FELT_SET",
  madeToOrder: false,
  createdAt: new Date("2026-01-01"),
  category: { name: "Felt Sets", slug: "felt-sets" },
  images: [{ url: "https://example.test/book.jpg", alt: "Felt book open" }],
  variants: [{ id: "v1", label: "Standard", price: 1800, stock: 10 }],
} as unknown as ProductCardData;

/** axe label-content-name-mismatch: visible text must be inside the name. */
function expectNameContainsVisibleText(link: HTMLElement) {
  expect(link).not.toHaveAttribute("aria-label");
}

describe("accessible names match visible text", () => {
  it("product card link is named by its visible title, without a repeated alt", () => {
    render(<ProductCard product={product} />);
    const link = screen.getByRole("link");
    expectNameContainsVisibleText(link);
    expect(link).toHaveAccessibleName(/Felt book/);
    // The title is read once: the photo inside the link is decorative.
    expect(link.textContent?.match(/Felt book/g)).toHaveLength(1);
    expect(link.querySelector("img")).toHaveAttribute("alt", "");
  });

  it("footer logo link is named by the store name and tagline", () => {
    render(<SiteFooter categories={[]} />);
    const link = screen.getByRole("link", {
      name: `${siteConfig.storeName} ${siteConfig.tagline}`,
    });
    expectNameContainsVisibleText(link);
    expect(link).toHaveAttribute("href", "/");
  });

  it("auth page logo link (image only) is named by the image alt", () => {
    render(
      <AuthShell title="Log in" welcome="Welcome back">
        <p>form</p>
      </AuthShell>,
    );
    const link = screen.getByRole("link", { name: "Art Passion home" });
    expectNameContainsVisibleText(link);
  });
});

describe("ids stay unique when a page is kept mounted twice", () => {
  it("gives each copy of an auth field its own id, keeping labels linked", () => {
    render(
      <>
        <form aria-label="first">
          <AuthField id="login-email" label="Email" />
          <PasswordField hint="At least 8" id="login-password" label="Password" />
        </form>
        <form aria-label="second">
          <AuthField id="login-email" label="Email" />
          <PasswordField hint="At least 8" id="login-password" label="Password" />
        </form>
      </>,
    );
    const emails = screen.getAllByLabelText("Email");
    expect(emails).toHaveLength(2);
    expect(emails[0].id).toMatch(/^login-email-/);
    expect(emails[0].id).not.toBe(emails[1].id);
    const passwords = screen.getAllByLabelText("Password");
    expect(passwords[0].id).not.toBe(passwords[1].id);
    expect(passwords[1]).toHaveAccessibleDescription("At least 8");
    const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("track order form ids are unique per instance", () => {
    render(
      <>
        <TrackOrderForm contactEmail="" whatsappNumber="" />
        <TrackOrderForm contactEmail="" whatsappNumber="" />
      </>,
    );
    const fields = screen.getAllByLabelText("Order number");
    expect(fields).toHaveLength(2);
    expect(fields[0].id).not.toBe(fields[1].id);
    expect(fields[0]).toHaveAccessibleDescription(
      /From your order confirmation page/,
    );
    const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(
      within(document.body).getAllByRole("status").length,
    ).toBeGreaterThanOrEqual(2);
  });
});
