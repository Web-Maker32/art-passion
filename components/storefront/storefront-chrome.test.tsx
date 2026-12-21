import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/queries/categories", () => ({ getAllCategories: vi.fn(async () => []) }));
vi.mock("@/components/storefront/site-header", () => ({ SiteHeader: () => null }));
vi.mock("@/components/storefront/site-footer", () => ({ SiteFooter: () => null }));
vi.mock("@/components/storefront/whatsapp-float", () => ({ WhatsAppFloat: () => null }));

import { AnnouncementBar } from "@/components/storefront/announcement-bar";
import { SiteHeader } from "@/components/storefront/site-header";
import { StorefrontChrome } from "@/components/storefront/storefront-chrome";

describe("StorefrontChrome", () => {
  it("renders the gold announcement bar once, outside the suspended header and right above it", () => {
    const tree = StorefrontChrome({ children: null }) as ReactElement<{
      children: ReactNode;
    }>;
    const types = Children.toArray(tree.props.children)
      .filter(isValidElement)
      .map((child) => child.type);

    expect(types.filter((type) => type === AnnouncementBar)).toHaveLength(1);
    expect(types.indexOf(AnnouncementBar)).toBe(types.indexOf(SiteHeader) - 1);
  });
});
