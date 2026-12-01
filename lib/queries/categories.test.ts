import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { cacheTag, findMany } = vi.hoisted(() => ({
  cacheTag: vi.fn(),
  findMany: vi.fn(),
}));
vi.mock("next/cache", () => ({
  cacheLife: vi.fn(),
  cacheTag,
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  updateTag: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ prisma: { category: { findMany } } }));

import { CATALOG_CACHE_TAG } from "@/lib/catalog-cache";
import {
  getAllCategories,
  getPublishedCategories,
} from "@/lib/queries/categories";

function row(slug: string, products = 0) {
  return { id: slug, name: slug, slug, _count: { products } };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getAllCategories", () => {
  it("includes empty categories, originals first, under the catalog tag", async () => {
    findMany.mockResolvedValue([
      row("bookmarks"),
      row("gift-sets", 2),
      row("felt-sets"),
    ]);

    const result = await getAllCategories();

    expect(result.map(({ slug }) => slug)).toEqual([
      "felt-sets",
      "gift-sets",
      "bookmarks",
    ]);
    const query = findMany.mock.calls[0][0];
    expect(query).not.toHaveProperty("where");
    expect(query.orderBy).toEqual({ name: "asc" });
    // Counts still cover published products only.
    expect(query.select._count.select.products).toEqual({
      where: { status: "PUBLISHED" },
    });
    expect(cacheTag).toHaveBeenCalledWith(CATALOG_CACHE_TAG);
  });

  it("returns an empty list when there are no categories", async () => {
    findMany.mockResolvedValue([]);
    expect(await getAllCategories()).toEqual([]);
  });
});

describe("getPublishedCategories", () => {
  it("still limits the shop filters to categories with published products", async () => {
    findMany.mockResolvedValue([]);

    await getPublishedCategories();

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { products: { some: { status: "PUBLISHED" } } },
      }),
    );
    expect(cacheTag).toHaveBeenCalledWith(CATALOG_CACHE_TAG);
  });
});
