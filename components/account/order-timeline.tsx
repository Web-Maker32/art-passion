import { BadgeCheck, Clock, Package, PackageCheck, Truck, XCircle, type LucideIcon } from "lucide-react";
import { cn } from "cn";
import type { OrderStatus } from "@/generated/prisma/client";
import { formatOrderDate, isoDate } from "@/lib/customer-dates";

type TimelineOrder = {
  status: OrderStatus;
  createdAt: Date;
  paidAt: Date | null;
  shippedAt: Date | null;
  deliveredAt: Date | null;
  cancelledAt: Date | null;
};

type Step = {
  status: OrderStatus;
  label: string;
  detail: string;
  icon: LucideIcon;
  date: Date | null;
};

const progress: OrderStatus[] = ["PENDING", "PAID", "PROCESSING", "SHIPPED", "DELIVERED"];

export function timelineSteps(order: TimelineOrder): Step[] {
  return [
    { status: "PENDING", label: "Order placed", detail: "Waiting for your Easypaisa payment.", icon: Clock, date: order.createdAt },
    { status: "PAID", label: "Payment confirmed", detail: "We have received your payment.", icon: BadgeCheck, date: order.paidAt },
    { status: "PROCESSING", label: "Being prepared", detail: "Your order is being made or packed by hand.", icon: Package, date: null },
    { status: "SHIPPED", label: "On its way", detail: "Your parcel is with the courier.", icon: Truck, date: order.shippedAt },
    { status: "DELIVERED", label: "Delivered", detail: "Your parcel has arrived.", icon: PackageCheck, date: order.deliveredAt },
  ];
}

/** A vertical, dated timeline. Cancelled and refunded orders show a notice. */
export function OrderTimeline({ order }: { order: TimelineOrder }) {
  if (order.status === "CANCELLED" || order.status === "REFUNDED") {
    return (
      <div
        className="border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-3 rounded-xl border p-4"
        role="status"
      >
        <XCircle aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
        <div>
          <p className="font-semibold">
            {order.status === "CANCELLED" ? "This order was cancelled." : "This order was refunded."}
          </p>
          {order.cancelledAt ? (
            <p className="mt-0.5 text-sm">
              <time dateTime={isoDate(order.cancelledAt)}>{formatOrderDate(order.cancelledAt)}</time>
            </p>
          ) : null}
        </div>
      </div>
    );
  }

  const current = progress.indexOf(order.status);
  const steps = timelineSteps(order);

  return (
    <ol aria-label="Order progress" className="space-y-0">
      {steps.map((step, index) => {
        const done = index <= current;
        const isCurrent = index === current;
        const isLast = index === steps.length - 1;
        const Icon = step.icon;
        return (
          <li
            aria-current={isCurrent ? "step" : undefined}
            className="relative flex gap-4 pb-6 last:pb-0"
            key={step.status}
          >
            {!isLast ? (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute top-9 bottom-0 left-[17px] w-0.5 rounded-full",
                  index < current ? "bg-brand dark:bg-gold-light" : "bg-silver-strong",
                )}
              />
            ) : null}
            <span
              className={cn(
                "relative z-10 inline-flex size-9 shrink-0 items-center justify-center rounded-full border-2",
                done
                  ? "border-brand bg-brand text-brand-foreground dark:border-gold-light dark:bg-gold-light dark:text-header-teal"
                  : "border-silver-strong bg-card text-muted-foreground",
                isCurrent && "ring-gold ring-offset-background ring-2 ring-offset-2",
              )}
            >
              <Icon aria-hidden="true" className="size-4" />
            </span>
            <div className="min-w-0 pt-1.5">
              <p className={cn("font-semibold", done ? "text-foreground" : "text-muted-foreground")}>
                {step.label}
                {isCurrent ? <span className="sr-only"> (current step)</span> : null}
              </p>
              {done && step.date ? (
                <p className="text-muted-foreground text-sm">
                  <time dateTime={isoDate(step.date)}>{formatOrderDate(step.date)}</time>
                </p>
              ) : null}
              {isCurrent ? <p className="text-muted-foreground mt-0.5 text-sm">{step.detail}</p> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
