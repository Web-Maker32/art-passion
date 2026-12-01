import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { sortCategoriesForDisplay } from "@/lib/catalog";
import { CATALOG_CACHE_TAG } from "@/lib/catalog-cache";

const categorySelect = {
  id: true,
  name: true,
  slug: true,
  _count: {
    select: {
      products: { where: { status: "PUBLISHED" } },
    },
  },
} satisfies Prisma.CategorySelect;

export type StoreCategory = Prisma.CategoryGetPayload<{
  select: typeof categorySelect;
}>;

/**
 * Every category, including empty ones, for the home page, footer and
 * suggestions. Adding or renaming one in the admin expires the tag.
 */
export async function getAllCategories(): Promise<StoreCategory[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_CACHE_TAG);

  const categories = await prisma.category.findMany({
    orderBy: { name: "asc" },
    select: categorySelect,
  });
  return sortCategoriesForDisplay(categories);
}

/** Only categories with published products, for the shop filters. */
export async function getPublishedCategories(): Promise<StoreCategory[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_CACHE_TAG);

  return prisma.category.findMany({
    where: { products: { some: { status: "PUBLISHED" } } },
    orderBy: { name: "asc" },
    select: categorySelect,
  });
}

export async function getCategoryBySlug(
  slug: string,
): Promise<StoreCategory | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_CACHE_TAG);

  // Categories with no published products still resolve so the storefront can
  // show a friendly empty state instead of a 404.
  return prisma.category.findUnique({
    where: { slug },
    select: categorySelect,
  });
}

export async function getPublishedCategorySlugs(): Promise<
  Array<{ slug: string }>
> {
  return prisma.category.findMany({
    where: { products: { some: { status: "PUBLISHED" } } },
    select: { slug: true },
  });
}
