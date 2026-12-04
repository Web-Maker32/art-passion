import { Check, Circle, CircleDot, XCircle } from "lucide-react";
import { cn } from "cn";
import { formatAdminDateTime } from "@/lib/admin-format";

export type OrderTimelineInput = {
  status: string;
  createdAt: Date;
  paymentReportedAt: Date | null;
  paidAt: Date | null;
  shippedAt: Date | null;
  deliveredAt: Date | null;
  cancelledAt?: Date | null;
};

type StepState = "done" | "current" | "upcoming" | "skipped";

export type TimelineStep = {
  key: string;
  label: string;
  at: Date | null;
  state: StepState;
};

const RANK: Record<string, number> = {
  PENDING: 0,
  PAID: 2,
  PROCESSING: 2,
  SHIPPED: 3,
  DELIVERED: 4,
};

/**
 * The five order milestones with a state each. A step counts as done when
 * its date is recorded or the order's status is already past it (older
 * orders may lack some dates). The first step not done is "current".
 */
export function buildOrderTimeline(order: OrderTimelineInput): TimelineStep[] {
  const rank = RANK[order.status] ?? -1;
  const stopped = order.status === "CANCELLED" || order.status === "REFUNDED";
  const raw: Array<Omit<TimelineStep, "state"> & { reached: boolean }> = [
    { key: "placed", label: "Placed", at: order.createdAt, reached: true },
    {
      key: "reported",
      label: "Payment reported",
      at: order.paymentReportedAt,
      reached: order.paymentReportedAt !== null || rank >= 2,
    },
    { key: "paid", label: "Paid", at: order.paidAt, reached: order.paidAt !== null || rank >= 2 },
    {
      key: "shipped",
      label: "Shipped",
      at: order.shippedAt,
      reached: order.shippedAt !== null || rank >= 3,
    },
    {
      key: "delivered",
      label: "Delivered",
      at: order.deliveredAt,
      reached: order.deliveredAt !== null || rank >= 4,
    },
  ];
  let currentGiven = false;
  return raw.map(({ reached, ...step }) => {
    if (reached) return { ...step, state: "done" };
    if (stopped) return { ...step, state: "skipped" };
    if (!currentGiven) {
      currentGiven = true;
      return { ...step, state: "current" };
    }
    return { ...step, state: "upcoming" };
  });
}

const stateText: Record<StepState, string> = {
  done: "Done",
  current: "Next",
  upcoming: "Not yet",
  skipped: "Skipped",
};

export function OrderStatusTimeline({ order }: { order: OrderTimelineInput }) {
  const steps = buildOrderTimeline(order);
  const stopped = order.status === "CANCELLED" || order.status === "REFUNDED";

  return (
    <div>
      <ol aria-label="Order progress" className="relative space-y-0">
        {steps.map((step, index) => {
          const Icon =
            step.state === "done"
              ? Check
              : step.state === "current"
                ? CircleDot
                : Circle;
          return (
            <li
              className="relative flex gap-3 pb-4 last:pb-0"
              data-state={step.state}
              key={step.key}
            >
              {index < steps.length - 1 && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute top-7 bottom-0 left-[13px] w-0.5",
                    step.state === "done" ? "bg-status-delivered" : "bg-border",
                  )}
                />
              )}
              <span
                aria-hidden="true"
                className={cn(
                  "relative z-[1] grid size-7 shrink-0 place-items-center rounded-full border-2",
                  step.state === "done" &&
                    "border-status-delivered bg-status-delivered text-background",
                  step.state === "current" &&
                    "border-gold bg-card text-gold-text dark:text-gold-light",
                  (step.state === "upcoming" || step.state === "skipped") &&
                    "border-border bg-card text-muted-foreground",
                )}
              >
                <Icon className="size-3.5" strokeWidth={3} />
              </span>
              <span className="min-w-0 pt-0.5">
                <span
                  className={cn(
                    "block text-sm font-medium",
                    (step.state === "upcoming" || step.state === "skipped") &&
                      "text-muted-foreground",
                  )}
                >
                  {step.label}
                  <span className="text-muted-foreground font-normal">
                    {" "}
                    · {stateText[step.state]}
                  </span>
                </span>
                {step.at && (
                  <span className="text-muted-foreground block text-xs">
                    {formatAdminDateTime(step.at)}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
      {stopped && (
        <p className="border-status-cancelled/40 bg-status-cancelled/10 mt-4 flex items-start gap-2 rounded-[8px] border px-3 py-2 text-sm">
          <XCircle
            aria-hidden="true"
            className="text-status-cancelled mt-0.5 size-4 shrink-0"
          />
          <span>
            {order.status === "REFUNDED" ? "Refunded" : "Cancelled"}
            {order.cancelledAt && (
              <span className="text-muted-foreground">
                {" "}
                · {formatAdminDateTime(order.cancelledAt)}
              </span>
            )}
          </span>
        </p>
      )}
    </div>
  );
}
