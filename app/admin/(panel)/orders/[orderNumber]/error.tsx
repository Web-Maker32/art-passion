"use client";

import { AdminRouteError } from "@/components/admin/admin-route-error";

export default function OrderError({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <AdminRouteError
      backHref="/admin/orders"
      backLabel="Back to orders"
      retry={retry}
      what="this order"
    />
  );
}
