import type { ReactNode } from "react";
import { AdminHeader } from "@/components/admin/admin-header";
import { io } from "next/cache";
import { requireAdmin } from "@/lib/admin-auth";
import { countNewCustomRequestsForAdmin } from "@/lib/custom-requests";
import { prisma } from "@/lib/db";
import { ADMIN_ORDER_SEARCH_MAX_LENGTH } from "@/lib/queries/admin-orders";

export default async function AdminPanelLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireAdmin();
  await io();
  const [pendingCount, newRequestCount] = await Promise.all([
    prisma.order.count({ where: { status: "PENDING" } }),
    countNewCustomRequestsForAdmin(),
  ]);
  return (
    <div className="admin-shell min-h-screen min-w-0 transition-[padding] duration-200 motion-reduce:transition-none lg:pl-[var(--admin-sidebar-width)]">
      <a
        href="#admin-content"
        className="bg-card text-foreground sr-only rounded-md px-4 py-3 focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50"
      >
        Skip to admin content
      </a>
      <AdminHeader
        newRequestCount={newRequestCount ?? 0}
        pendingCount={pendingCount}
        searchMaxLength={ADMIN_ORDER_SEARCH_MAX_LENGTH}
      />
      <main
        id="admin-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-7xl min-w-0 px-4 pt-6 pb-10 sm:px-6 lg:px-8"
      >
        {children}
      </main>
    </div>
  );
}
