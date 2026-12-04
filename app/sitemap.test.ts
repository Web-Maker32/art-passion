import { beforeEach, describe, expect, it, vi } from "vitest";

const { findCategories, findProducts } = vi.hoisted(() => ({
  findCategories: vi.fn(),
  findProducts: vi.fn(),
}));
vi.mock("@/lib/db", () => ({
  prisma: {
    category: { findMany: findCategories },
    product: { findMany: findProducts },
  },
}));

import sitemap from "@/app/sitemap";

beforeEach(() => {
  vi.clearAllMocks();
  findProducts.mockResolvedValue([]);
});

describe("sitemap categories", () => {
  it("lists a new category once it has a published product", async () => {
    findCategories.mockResolvedValue([{ slug: "wall-art" }]);

    const urls = (await sitemap()).map(({ url }) => url);

    expect(urls).toContain("http://localhost:3000/categories/wall-art");
    expect(findCategories).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { products: { some: { status: "PUBLISHED" } } },
      }),
    );
  });

  it("still lists the static pages when there are no categories", async () => {
    findCategories.mockResolvedValue([]);

    const urls = (await sitemap()).map(({ url }) => url);

    expect(urls).toContain("http://localhost:3000/products");
    expect(urls).toContain("http://localhost:3000/custom-order");
    expect(urls.some((url) => url.includes("/categories/"))).toBe(false);
    // Private pages stay out, including the admin request list.
    expect(urls.some((url) => /\/admin|\/order\/|\/checkout/.test(url))).toBe(
      false,
    );
  });
});
