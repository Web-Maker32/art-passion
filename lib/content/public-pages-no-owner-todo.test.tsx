import fs from "node:fs";
import path from "node:path";
import { cleanup, render } from "@testing-library/react";
import type { ComponentType } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// The custom order page waits for a request before it renders.
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("server-only", () => ({}));

import AboutPage from "@/app/(info)/about/page";
import ContactPage from "@/app/(info)/contact/page";
import FaqPage from "@/app/(info)/faq/page";
import PaymentInfoPage from "@/app/(info)/payment-info/page";
import PrivacyPolicyPage from "@/app/(info)/privacy-policy/page";
import ShippingAndReturnsPage from "@/app/(info)/shipping-and-returns/page";
import TermsPage from "@/app/(info)/terms/page";
import CustomOrderPage from "@/app/(shop)/custom-order/page";
import { SiteFooter } from "@/components/storefront/site-footer";

const MARKER = "TODO(owner)";

// vitest.setup.ts leaves the shop city, email, Instagram and Facebook unset,
// so siteConfig holds TODO(owner) values for them here: the pages must hide
// those, not print them.
const staticPages: Array<[string, ComponentType]> = [
  ["/about", AboutPage],
  ["/contact", ContactPage],
  ["/faq", FaqPage],
  ["/payment-info", PaymentInfoPage],
  ["/privacy-policy", PrivacyPolicyPage],
  ["/shipping-and-returns", ShippingAndReturnsPage],
  ["/terms", TermsPage],
];

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(entry.name) && !entry.name.includes(".test.")
      ? [full]
      : [];
  });
}

describe("no TODO(owner) text on public pages", () => {
  afterEach(() => {
    cleanup();
  });

  it.each(staticPages)("%s shows no owner TODO", (_route, Page) => {
    const { container } = render(<Page />);
    expect(container.innerHTML).not.toContain(MARKER);
    expect(container.textContent).not.toMatch(/TODO/);
  });

  it("/custom-order shows no owner TODO", async () => {
    const { container } = render(await CustomOrderPage());
    expect(container.innerHTML).not.toContain(MARKER);
  });

  it("the site footer shows no owner TODO", () => {
    const { container } = render(<SiteFooter categories={[]} />);
    expect(container.innerHTML).not.toContain(MARKER);
  });

  it("no public page, storefront component or content module writes one", () => {
    const roots = [
      "app/(info)",
      "app/(shop)",
      "components/content",
      "components/storefront",
      "lib/content",
    ];
    const offending = roots
      .flatMap((dir) => sourceFiles(path.join(process.cwd(), dir)))
      .filter((file) => fs.readFileSync(file, "utf8").includes(MARKER))
      .map((file) => path.relative(process.cwd(), file).replaceAll("\\", "/"));
    expect(offending).toEqual([]);
  });
});
