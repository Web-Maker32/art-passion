import { describe, expect, it } from "vitest";
import {
  getCategoryDescription,
  getCategoryMetaDescription,
  sortCategoriesForDisplay,
  storeCategories,
} from "@/lib/catalog";

describe("storeCategories", () => {
  it("lists the four original collections in order", () => {
    expect(storeCategories.map((category) => category.name)).toEqual([
      "Felt Play Sets",
      "Coloring Kits",
      "Painting Kits",
      "Gift Sets",
    ]);
  });

  it("uses unique lowercase-kebab-case slugs", () => {
    const slugs = storeCategories.map((category) => category.slug);

    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) {
      expect(slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    }
  });
});

describe("category descriptions", () => {
  it("keeps the original copy, even after a rename", () => {
    for (const { slug, description, metaDescription } of storeCategories) {
      const renamed = { slug, name: "New name" };
      expect(description.trim()).not.toBe("");
      expect(getCategoryDescription(renamed)).toBe(description);
      expect(getCategoryMetaDescription(renamed)).toBe(metaDescription);
    }
  });

  // "constructor" would resolve to a built-in function on a plain object.
  it.each(["wall-art", "constructor"])(
    "falls back to text with the category name for %s",
    (slug) => {
      const category = { slug, name: "Wall Art" };
      expect(getCategoryDescription(category)).toBe(
        "Explore handmade pieces in Wall Art at Art Passion.",
      );
      expect(getCategoryMetaDescription(category)).toContain(
        "Explore handmade pieces in Wall Art at Art Passion, made by hand",
      );
    },
  );
});

describe("sortCategoriesForDisplay", () => {
  it("puts the originals first and keeps the given order for the rest", () => {
    const input = [
      "bookmarks",
      "coloring-kits",
      "felt-sets",
      "gift-sets",
      "painting-kits",
      "wall-art",
    ].map((slug) => ({ slug }));

    expect(sortCategoriesForDisplay(input).map(({ slug }) => slug)).toEqual([
      "felt-sets",
      "coloring-kits",
      "painting-kits",
      "gift-sets",
      "bookmarks",
      "wall-art",
    ]);
    expect(input[0].slug).toBe("bookmarks");
  });

  it("handles an empty list", () => {
    expect(sortCategoriesForDisplay([])).toEqual([]);
  });
});
