"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { duplicateAdminProduct } from "@/actions/admin-products";

/**
 * Copies a product as a new draft (title + " (copy)", variants, no images) and
 * opens the copy for editing. Lives in the product row, not in the menu item,
 * so the pending state outlasts the menu closing and a second copy cannot be
 * started from a reopened menu.
 */
export function useDuplicateProduct(productId: string) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function duplicate() {
    startTransition(async () => {
      const result = await duplicateAdminProduct({ productId });
      if (result.success) {
        toast.success(result.message);
        if (result.productId) {
          router.push(`/admin/products/${result.productId}`);
        } else {
          router.refresh();
        }
      } else {
        toast.error(result.message);
      }
    });
  }

  return { duplicate, isPending };
}
