"use client";

import { AdminRouteError } from "@/components/admin/admin-route-error";

export default function AdminLoginError({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <main className="bg-cta-band flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="bg-card w-full max-w-md rounded-2xl border p-6">
        <AdminRouteError
          backHref="/"
          backLabel="Back to store"
          retry={retry}
          what="the sign-in page"
        />
      </div>
    </main>
  );
}
