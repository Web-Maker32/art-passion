import Link from "next/link";
import { ChevronRight, Package } from "lucide-react";
import {
  orderStatusBadgeVariants,
  orderStatusLabels,
} from "@/components/storefront/order-status-tracker";
import { Badge } from "@/components/ui/badge";
import { formatOrderDate, isoDate } from "@/lib/customer-dates";
import { formatPrice } from "@/lib/format";
import type { CustomerOrderSummary } from "@/lib/queries/customer-orders";

/** One order in the account's order history. The whole card is the link. */
export function OrderCard({ order }: { order: CustomerOrderSummary }) {
  const more = order.itemCount > 1 ? ` and ${order.itemCount - 1} more` : "";
  return (
    <Link
      className="group border-silver bg-card text-card-foreground shadow-soft lift-sm press hover-fine:hover:border-brand dark:hover-fine:hover:border-gold-light focus-visible:outline-ring flex items-center gap-4 rounded-2xl border p-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 sm:p-5"
      href={`/account/orders/${encodeURIComponent(order.orderNumber)}`}
    >
      <span
        aria-hidden="true"
        className="bg-brand/10 text-brand dark:bg-gold/15 dark:text-gold-light hidden size-11 shrink-0 items-center justify-center rounded-xl min-[400px]:inline-flex"
      >
        <Package className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="font-heading text-base font-semibold tabular-nums">
            {order.orderNumber}
          </span>
          <Badge variant={orderStatusBadgeVariants[order.status]}>
            {orderStatusLabels[order.status]}
          </Badge>
        </span>
        <span className="text-muted-foreground mt-1 block text-sm">
          <time dateTime={isoDate(order.createdAt)}>
            {formatOrderDate(order.createdAt)}
          </time>
          {order.firstItemTitle ? (
            <>
              {" · "}
              <span className="[overflow-wrap:anywhere]">
                {order.firstItemTitle}
                {more}
              </span>
            </>
          ) : null}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-2">
        <span className="font-semibold tabular-nums">
          {formatPrice(order.total)}
        </span>
        <ChevronRight
          aria-hidden="true"
          className="text-muted-foreground motion-safe:duration-interaction motion-safe:ease-interaction size-5 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5"
        />
      </span>
    </Link>
  );
}
