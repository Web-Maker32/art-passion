import type { CustomRequestStatus } from "@/generated/prisma/client";
import { StatusPill, type StatusTone } from "@/components/admin/status-pill";
import { customRequestStatusLabels } from "@/lib/custom-request-display";

/** Custom request statuses on the same pill as orders (text label + tint). */
export const requestStatusTones: Record<CustomRequestStatus, StatusTone> = {
  NEW: "pending",
  CONTACTED: "processing",
  ACCEPTED: "paid",
  DECLINED: "archived",
  COMPLETED: "delivered",
};

export function RequestStatusBadge({
  status,
  className,
}: {
  status: CustomRequestStatus;
  className?: string;
}) {
  return (
    <StatusPill
      className={className}
      label={customRequestStatusLabels[status]}
      tone={requestStatusTones[status]}
    />
  );
}
