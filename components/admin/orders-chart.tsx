import { CalendarDays } from "lucide-react";
import type { DashboardSalesBucket } from "@/lib/queries/admin-dashboard";
import { formatPrice } from "@/lib/format";

const VIEW_WIDTH = 280;
const VIEW_HEIGHT = 120;
const GAP = 4;

/**
 * Sales per day for the last 14 Karachi days, drawn as plain SVG bars — no
 * chart library. The same figures are always available as a table below
 * the chart (for screen readers, and for anyone who wants exact numbers).
 */
export function OrdersChart({ buckets }: { buckets: DashboardSalesBucket[] }) {
  const totalOrders = buckets.reduce((sum, bucket) => sum + bucket.count, 0);
  const totalSales = buckets.reduce((sum, bucket) => sum + bucket.revenue, 0);
  const max = Math.max(1, ...buckets.map((bucket) => bucket.revenue));
  const today = buckets[buckets.length - 1];
  const barWidth =
    buckets.length > 0
      ? (VIEW_WIDTH - GAP * (buckets.length - 1)) / buckets.length
      : 0;
  const summary =
    totalOrders === 0
      ? "No orders in the last 14 days."
      : `${formatPrice(totalSales)} in sales from ${totalOrders} ${totalOrders === 1 ? "order" : "orders"} over the last 14 days.`;

  if (totalOrders === 0) {
    return (
      <div className="border-border flex h-36 flex-col items-center justify-center gap-1.5 rounded-[10px] border border-dashed px-4 text-center">
        <CalendarDays aria-hidden="true" className="text-muted-foreground size-5" />
        <p className="text-sm font-medium">No orders in the last 14 days</p>
        <p className="text-muted-foreground text-xs">
          New orders will appear here as they come in.
        </p>
      </div>
    );
  }

  return (
    <figure className="m-0">
      <p className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-2xl font-semibold tabular-nums">
          {formatPrice(totalSales)}
        </span>
        <span className="text-muted-foreground text-sm">
          from {totalOrders} {totalOrders === 1 ? "order" : "orders"}
        </span>
      </p>
      <svg
        aria-label={`Sales per day. ${summary} The table below lists each day.`}
        className="block h-36 w-full"
        preserveAspectRatio="none"
        role="img"
        viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      >
        <line
          className="stroke-border"
          strokeDasharray="3 3"
          vectorEffect="non-scaling-stroke"
          x1={0}
          x2={VIEW_WIDTH}
          y1={0.5}
          y2={0.5}
        />
        <line
          className="stroke-border"
          vectorEffect="non-scaling-stroke"
          x1={0}
          x2={VIEW_WIDTH}
          y1={VIEW_HEIGHT - 0.5}
          y2={VIEW_HEIGHT - 0.5}
        />
        {buckets.map((bucket, index) => {
          const height =
            bucket.revenue === 0
              ? 1.5
              : Math.max(4, (bucket.revenue / max) * (VIEW_HEIGHT - 4));
          const isToday = bucket.date === today?.date;
          return (
            <rect
              className={
                bucket.revenue === 0
                  ? "fill-border"
                  : isToday
                    ? "fill-gold"
                    : "fill-status-shipped"
              }
              data-testid="sales-bar"
              height={height}
              key={bucket.date}
              rx={1.5}
              width={barWidth}
              x={index * (barWidth + GAP)}
              y={VIEW_HEIGHT - height}
            >
              <title>
                {`${bucket.label}: ${formatPrice(bucket.revenue)}, ${bucket.count} ${bucket.count === 1 ? "order" : "orders"}`}
              </title>
            </rect>
          );
        })}
      </svg>
      <div aria-hidden="true" className="mt-1 flex gap-1">
        {buckets.map((bucket) => (
          <span
            className="text-muted-foreground min-w-0 flex-1 truncate text-center text-[10px] leading-4"
            key={bucket.date}
          >
            <span className="sm:hidden">{bucket.day}</span>
            <span className="hidden sm:inline">{bucket.label}</span>
          </span>
        ))}
      </div>
      <figcaption className="text-muted-foreground mt-2 text-xs leading-5">
        Sales count orders paid onwards; the order count excludes cancelled
        and refunded. Today is gold. Days use Asia/Karachi.
      </figcaption>
      <details className="group/table mt-3">
        <summary className="text-gold-text dark:text-gold-light hover-fine:hover:underline inline-flex min-h-11 cursor-pointer items-center rounded-sm text-sm font-medium underline-offset-4 sm:min-h-8">
          <span className="group-open/table:hidden">Show as table</span>
          <span className="hidden group-open/table:inline">Hide table</span>
        </summary>
        <div className="mt-2 overflow-x-auto rounded-[8px] border">
          <table className="w-full text-sm">
            <caption className="sr-only">Sales and orders per day</caption>
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-3 py-2 font-medium" scope="col">
                  Day
                </th>
                <th className="px-3 py-2 text-right font-medium" scope="col">
                  Orders
                </th>
                <th className="px-3 py-2 text-right font-medium" scope="col">
                  Sales
                </th>
              </tr>
            </thead>
            <tbody>
              {buckets.map((bucket) => (
                <tr className="border-t" key={bucket.date}>
                  <th className="px-3 py-1.5 text-left font-normal" scope="row">
                    {bucket.label}
                    {bucket.date === today?.date && (
                      <span className="text-muted-foreground"> (today)</span>
                    )}
                  </th>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {bucket.count}
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {formatPrice(bucket.revenue)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
