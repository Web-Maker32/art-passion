import { describe, expect, it } from "vitest";
import {
  hasNarrowingFilters,
  parseProductFilters,
  productFilterSchema,
} from "@/lib/product-filters";

describe("productFilterSchema", () => {
  it("validates and coerces supported URL filter values", () => {
    expect(
      productFilterSchema.parse({
        category: "felt-sets",
        type: "FELT_SET",
        minPrice: "1000",
        maxPrice: "5000",
        inStock: "true",
        sort: "price-asc",
        page: "2",
      }),
    ).toEqual({
      category: "felt-sets",
      type: "FELT_SET",
      minPrice: 1000,
      maxPrice: 5000,
      inStock: true,
      sort: "price-asc",
      page: 2,
    });
  });

  it("rejects invalid product types, prices, and inverted ranges", () => {
    expect(
      productFilterSchema.safeParse({ type: "UNKNOWN" }).success,
    ).toBe(false);
    expect(
      productFilterSchema.safeParse({ minPrice: 5000, maxPrice: 1000 })
        .success,
    ).toBe(false);
    expect(productFilterSchema.safeParse({ page: "0" }).success).toBe(false);
  });

  it("uses safe defaults for invalid URL parameters", () => {
    expect(parseProductFilters({ type: "not-a-type", page: "0" })).toEqual({
      inStock: false,
      sort: "newest",
      page: 1,
    });
  });
});

describe("hasNarrowingFilters", () => {
  it("is false for the plain listing, sorting and paging", () => {
    expect(hasNarrowingFilters(parseProductFilters({}))).toBe(false);
    expect(
      hasNarrowingFilters(parseProductFilters({ sort: "price-asc", page: "2" })),
    ).toBe(false);
  });

  it.each([
    [{ category: "kits" }],
    [{ type: "KIT" }],
    [{ minPrice: "0" }],
    [{ maxPrice: "5000" }],
    [{ inStock: "true" }],
  ])("is true for %j", (params) => {
    expect(hasNarrowingFilters(parseProductFilters(params))).toBe(true);
  });
});
