"use client";

import { AdminRouteError } from "@/components/admin/admin-route-error";

export default function ProductEditError({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <AdminRouteError
      backHref="/admin/products"
      backLabel="Back to products"
      retry={retry}
      what="this product"
    />
  );
}
