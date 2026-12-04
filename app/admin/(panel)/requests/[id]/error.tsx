"use client";

import { AdminRouteError } from "@/components/admin/admin-route-error";

export default function RequestError({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <AdminRouteError
      backHref="/admin/requests"
      backLabel="Back to requests"
      retry={retry}
      what="this request"
    />
  );
}
