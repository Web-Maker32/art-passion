"use client";

import { AdminRouteError } from "@/components/admin/admin-route-error";

export default function ProductNewError({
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
      what="the product form"
    />
  );
}
