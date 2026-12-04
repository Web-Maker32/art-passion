import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { slugifyTitle } from "@/lib/admin-product-schema";
import type { AdminCategoryRow } from "@/lib/admin-category-schema";

/**
 * Server-side category management for the admin: list with product counts,
 * create (auto-generates a unique slug) and rename (keeps the slug stable so
 * storefront URLs and existing product relations keep working). Consumed by
 * actions/admin-categories.ts.
 */

export type { AdminCategoryRow };

export type CategoryMutationResult =
  | { status: "created"; id: string; message: string }
  | { status: "renamed"; message: string }
  | { status: "deleted"; message: string }
  | { status: "in_use"; productCount: number }
  | { status: "not_found" }
  | { status: "name_taken" }
  | { status: "no_letters" };

/** Slug base for names with no usable Latin letters or digits (e.g. Urdu). */
export const FALLBACK_CATEGORY_SLUG = "category";

/** True when the name has at least one letter or digit in any script. */
export function hasLetterOrDigit(name: string): boolean {
  return /[\p{L}\p{N}]/u.test(name);
}

/**
 * Slug base for a new category. Names written only in a non-Latin script,
 * such as Urdu, have nothing to transliterate, so they share the base
 * "category" and are numbered: category, category-2, and so on.
 */
export function categorySlugBase(name: string): string {
  return slugifyTitle(name) || FALLBACK_CATEGORY_SLUG;
}

function isSlugConflict(error: unknown): boolean {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== "P2002"
  ) {
    return false;
  }
  const target = error.meta?.target;
  // The slug is Category's only unique column besides the id, so a conflict
  // without a reported target can only be the slug.
  if (target === undefined) return true;
  return Array.isArray(target)
    ? target.includes("slug")
    : String(target).includes("slug");
}

export async function listAdminCategories(): Promise<AdminCategoryRow[]> {
  const rows = await prisma.category.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      slug: true,
      _count: { select: { products: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    productCount: row._count.products,
  }));
}

async function isNameTaken(
  name: string,
  categoryId?: string,
): Promise<boolean> {
  const existing = await prisma.category.findFirst({
    where: { name: { equals: name, mode: "insensitive" } },
    select: { id: true },
  });
  return existing !== null && existing.id !== categoryId;
}

async function isSlugTaken(slug: string): Promise<boolean> {
  const existing = await prisma.category.findUnique({
    where: { slug },
    select: { id: true },
  });
  return existing !== null;
}

async function findFreeSlug(base: string): Promise<string> {
  let candidate = base;
  let suffix = 2;
  while (await isSlugTaken(candidate)) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
    if (suffix > 100) return `${base}-${Date.now()}`;
  }
  return candidate;
}

export async function createCategory(
  name: string,
): Promise<CategoryMutationResult> {
  if (!hasLetterOrDigit(name)) return { status: "no_letters" };
  if (await isNameTaken(name)) return { status: "name_taken" };

  const base = categorySlugBase(name);
  // Two categories created at the same moment can both pick the same free
  // slug. The unique index rejects the second, so look again and retry.
  const maxAttempts = 3;
  for (let attempt = 1; ; attempt += 1) {
    const slug = await findFreeSlug(base);
    try {
      const created = await prisma.category.create({
        data: { name, slug },
        select: { id: true },
      });
      return {
        status: "created",
        id: created.id,
        message: "Category created.",
      };
    } catch (error) {
      if (!isSlugConflict(error) || attempt >= maxAttempts) throw error;
    }
  }
}

export async function renameCategory(
  id: string,
  name: string,
): Promise<CategoryMutationResult> {
  const existing = await prisma.category.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) return { status: "not_found" };

  if (await isNameTaken(name, id)) return { status: "name_taken" };

  // Only the display name changes; the slug stays stable so storefront URLs
  // and product relations keep working.
  await prisma.category.update({ where: { id }, data: { name } });
  return { status: "renamed", message: "Category renamed." };
}

/**
 * Deletes a category only when no product uses it. Products keep a required
 * category (ON DELETE RESTRICT), so the database refuses a race as well.
 */
export async function deleteCategory(
  id: string,
): Promise<CategoryMutationResult> {
  const existing = await prisma.category.findUnique({
    where: { id },
    select: { _count: { select: { products: true } } },
  });
  if (!existing) return { status: "not_found" };
  if (existing._count.products > 0) {
    return { status: "in_use", productCount: existing._count.products };
  }
  try {
    await prisma.category.delete({ where: { id }, select: { id: true } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") return { status: "not_found" };
      if (error.code === "P2003") return { status: "in_use", productCount: 1 };
    }
    throw error;
  }
  return { status: "deleted", message: "Category deleted." };
}
