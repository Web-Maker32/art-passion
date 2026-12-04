"use server";

import { revalidatePath } from "next/cache";
import { assertAdmin } from "@/lib/admin-auth";
import { invalidateCatalogCache } from "@/lib/catalog-cache";
import {
  createCategorySchema,
  deleteCategorySchema,
  renameCategorySchema,
} from "@/lib/admin-category-schema";
import {
  createCategory,
  deleteCategory,
  renameCategory,
  type CategoryMutationResult,
} from "@/lib/admin-categories";

export type AdminCategoryActionResult =
  | { success: true; message: string; id?: string }
  | { success: false; message: string };

const unauthorizedResult: AdminCategoryActionResult = {
  success: false,
  message: "Your session expired. Please sign in again.",
};

function revalidateCategoryPaths(): void {
  revalidatePath("/admin/categories");
  revalidatePath("/admin/products");
  revalidatePath("/admin/products/new");
  // Category names surface in storefront navigation.
  revalidatePath("/");
  // Category rename/add changes the cached storefront catalog and sitemap.
  invalidateCatalogCache();
}

function mutationToResult(
  result: CategoryMutationResult,
): AdminCategoryActionResult {
  switch (result.status) {
    case "created":
      revalidateCategoryPaths();
      return { success: true, message: result.message, id: result.id };
    case "renamed":
    case "deleted":
      revalidateCategoryPaths();
      return { success: true, message: result.message };
    case "in_use":
      return {
        success: false,
        message:
          result.productCount === 1
            ? "1 product still uses this category. Move it to another category first."
            : `${result.productCount} products still use this category. Move them to another category first.`,
      };
    case "not_found":
      return { success: false, message: "That category could not be found." };
    case "name_taken":
      return {
        success: false,
        message: "A category with that name already exists.",
      };
    case "no_letters":
      return {
        success: false,
        message: "Use at least one letter or number in the name.",
      };
  }
}

export async function createAdminCategory(
  input: unknown,
): Promise<AdminCategoryActionResult> {
  const auth = await assertAdmin();
  if (!auth.authorized) return unauthorizedResult;

  const parsed = createCategorySchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Enter a valid name.",
    };
  }

  const result = await createCategory(parsed.data.name);
  return mutationToResult(result);
}

export async function renameAdminCategory(
  input: unknown,
): Promise<AdminCategoryActionResult> {
  const auth = await assertAdmin();
  if (!auth.authorized) return unauthorizedResult;

  const parsed = renameCategorySchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Enter a valid name.",
    };
  }

  const result = await renameCategory(parsed.data.id, parsed.data.name);
  return mutationToResult(result);
}

export async function deleteAdminCategory(
  input: unknown,
): Promise<AdminCategoryActionResult> {
  const auth = await assertAdmin();
  if (!auth.authorized) return unauthorizedResult;

  const parsed = deleteCategorySchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, message: "That category could not be found." };
  }

  const result = await deleteCategory(parsed.data.id);
  return mutationToResult(result);
}
