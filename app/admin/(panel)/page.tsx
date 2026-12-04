import type { Metadata } from "next";
import Link from "next/link";
import { io } from "next/cache";
import {
  Banknote,
  CalendarDays,
  Check,
  ChevronDown,
  Clock,
  MessageSquareText,
  PackageSearch,
  PackageX,
  Receipt,
  ShoppingBag,
  TrendingUp,
  Truck,
} from "lucide-react";
import { requireAdmin } from "@/lib/admin-auth";
import { getAdminDashboard } from "@/lib/queries/admin-dashboard";
import { countNewCustomRequestsForAdmin } from "@/lib/custom-requests";
import { formatPrice } from "@/lib/format";
import { RelativeTime } from "@/components/admin/relative-time";
import { buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { OrderStatusBadge } from "@/components/admin/order-status-badge";
import { OrdersChart } from "@/components/admin/orders-chart";
import { StatCard } from "@/components/admin/stat-card";
import { Chip } from "@/components/admin/chip";
import { SectionCard } from "@/components/admin/admin-cards";
import { AdminEmptyState } from "@/components/admin/admin-empty-state";
import { LaunchChecklistCard } from "@/components/admin/launch-checklist";

export const metadata: Metadata = { title: "Dashboard" };

// cacheComponents: requireAdmin() reads the session cookie and the dashboard
// reads live order data. Render this page at request time.
export const instant = false;

type SearchParams = Promise<{ showCancelled?: string | string[] }>;

function firstString(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await requireAdmin();
  await io();
  const params = await searchParams;
  const showCancelled = firstString(params.showCancelled) === "1";
  const [dashboard, newRequests] = await Promise.all([
    getAdminDashboard(new Date(), { includeCancelled: showCancelled }),
    countNewCustomRequestsForAdmin(),
  ]);
  const { attention, revenue } = dashboard;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Dashboard"
        description="Your shop at a glance. All times and day boundaries use Asia/Karachi."
        actions={
          <>
            <Link className={buttonVariants()} href="/admin/products/new">
              + New product
            </Link>
            <Link
              className={buttonVariants({ variant: "outline" })}
              href="/"
              target="_blank"
              rel="noopener noreferrer"
            >
              View store
            </Link>
          </>
        }
      />

      <section aria-labelledby="attention-heading" className="space-y-3">
        <h2 id="attention-heading" className="text-base font-semibold">
          Needs attention
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
          <StatCard
            icon={Clock}
            label="Pending orders"
            value={attention.pending}
            tone={attention.pending > 0 ? "gold" : "default"}
            hint={
              attention.pendingPaymentReported > 0 ? (
                <Chip tone="gold">
                  {attention.pendingPaymentReported} payment reported
                </Chip>
              ) : (
                "Waiting for payment."
              )
            }
            href="/admin/orders?status=PENDING"
          />
          <StatCard
            icon={MessageSquareText}
            label="New requests"
            value={newRequests ?? "—"}
            tone={newRequests ? "gold" : "default"}
            hint={
              newRequests === null
                ? "Available once the requests migration is applied."
                : "Not yet answered."
            }
            href="/admin/requests?status=NEW"
          />
          <StatCard
            icon={Truck}
            label="To ship"
            value={attention.awaitingShipment}
            hint="Paid, to pack and send."
            href="/admin/orders?status=TO_SHIP"
          />
          <StatCard
            icon={PackageSearch}
            label="Low stock"
            value={attention.lowStock}
            tone={attention.outOfStock > 0 ? "danger" : "default"}
            hint={
              attention.outOfStock > 0
                ? `1–2 left. ${attention.outOfStock} at zero.`
                : "Variants with 1–2 left."
            }
            href="/admin/products?stock=low"
          />
          <StatCard
            className="col-span-2 lg:col-span-1"
            icon={TrendingUp}
            label="Sales, last 7 days"
            value={formatPrice(revenue.week)}
            hint={`Today ${formatPrice(revenue.today)}`}
          />
        </div>
      </section>

      <SectionCard
        title="Sales — last 14 days"
        description="Paid orders, by order date."
      >
        <OrdersChart buckets={dashboard.chart} />
      </SectionCard>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <SectionCard
          title="Recent orders"
          flush
          actions={
            <>
              {/* GET form so the toggle works without JS; chip mirrors ToggleChip. */}
              <form action="/admin" method="get">
                <input
                  name="showCancelled"
                  type="hidden"
                  value={showCancelled ? "" : "1"}
                />
                <button
                  aria-pressed={showCancelled}
                  className={`inline-flex h-11 items-center gap-2 rounded-[8px] border px-3.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] motion-reduce:transition-none sm:h-9 ${
                    showCancelled
                      ? "border-gold bg-gold/15 text-foreground"
                      : "border-input text-muted-foreground hover-fine:hover:border-gold"
                  }`}
                  type="submit"
                >
                  {showCancelled && (
                    <Check
                      aria-hidden="true"
                      className="text-gold-text dark:text-gold-light size-4"
                    />
                  )}
                  Show cancelled
                </button>
              </form>
              <Link
                className={buttonVariants({ variant: "outline", size: "sm" })}
                href="/admin/orders"
              >
                View all orders
              </Link>
            </>
          }
        >
          {dashboard.latestOrders.length === 0 ? (
            <AdminEmptyState
              icon={ShoppingBag}
              title="No orders yet"
              description="They will appear here as soon as customers checkout."
            />
          ) : (
            <>
              <ul className="divide-y sm:hidden">
                {dashboard.latestOrders.map((order) => {
                  const dimmed =
                    order.status === "CANCELLED" || order.status === "REFUNDED";
                  return (
                    <li
                      className={dimmed ? "opacity-75" : undefined}
                      key={order.orderNumber}
                    >
                      <Link
                        className="block px-4 py-3"
                        href={`/admin/orders/${order.orderNumber}`}
                      >
                        <span className="flex items-center justify-between gap-3">
                          <span className="font-semibold">
                            {order.orderNumber}
                          </span>
                          <OrderStatusBadge status={order.status} />
                        </span>
                        <span className="mt-1 flex items-center justify-between gap-3 text-sm">
                          <span className="text-muted-foreground truncate">
                            {order.customerName}
                          </span>
                          <span className="font-semibold tabular-nums">
                            {formatPrice(order.total)}
                          </span>
                        </span>
                        <RelativeTime
                          className="text-muted-foreground mt-0.5 block text-xs"
                          date={order.createdAt}
                        />
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <div className="hidden sm:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Order</TableHead>
                      <TableHead>Customer</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="text-right">Placed</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dashboard.latestOrders.map((order) => {
                      const dimmed =
                        order.status === "CANCELLED" ||
                        order.status === "REFUNDED";
                      return (
                        <TableRow
                          className={dimmed ? "opacity-75" : undefined}
                          key={order.orderNumber}
                        >
                          <TableCell>
                            <Link
                              className="font-semibold underline-offset-4 hover:underline"
                              href={`/admin/orders/${order.orderNumber}`}
                            >
                              {order.orderNumber}
                            </Link>
                          </TableCell>
                          <TableCell className="max-w-48">
                            <span
                              className="block truncate"
                              title={order.customerName}
                            >
                              {order.customerName}
                            </span>
                          </TableCell>
                          <TableCell>
                            <OrderStatusBadge status={order.status} />
                          </TableCell>
                          <TableCell className="text-right font-semibold">
                            {formatPrice(order.total)}
                          </TableCell>
                          <TableCell className="text-muted-foreground text-right text-xs">
                            <RelativeTime date={order.createdAt} />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </SectionCard>

        <LaunchChecklistCard
          draftCount={dashboard.draftCount}
          items={dashboard.checklist}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard
          title="Low stock"
          description="2 or fewer left (made-to-order excluded)"
          flush
        >
          {dashboard.lowStockVariants.length === 0 ? (
            <AdminEmptyState
              className="py-8"
              icon={PackageSearch}
              title="Nothing is running low"
              description="Stock levels look healthy. Nice."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead className="text-right">Stock</TableHead>
                  <TableHead className="text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dashboard.lowStockVariants.map((variant) => (
                  <TableRow key={variant.variantId}>
                    <TableCell className="max-w-56">
                      <span
                        className="block truncate font-medium"
                        title={variant.productTitle}
                      >
                        {variant.productTitle}
                      </span>
                      <span className="text-muted-foreground block truncate text-xs">
                        {variant.variantLabel}
                      </span>
                    </TableCell>
                    <TableCell
                      className={`text-right font-semibold ${
                        variant.stock === 0
                          ? "text-status-cancelled"
                          : "text-status-pending"
                      }`}
                    >
                      {variant.stock} left
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        className={buttonVariants({
                          variant: "outline",
                          size: "xs",
                        })}
                        href={`/admin/products/${variant.productId}`}
                      >
                        Edit
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </SectionCard>

        <SectionCard
          title="Top products"
          description="Units sold, last 30 days · revenue statuses only"
          flush
        >
          {dashboard.topProducts.length === 0 ? (
            <AdminEmptyState
              className="py-8"
              icon={TrendingUp}
              title="No sales yet"
              description="No sales in the last 30 days."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">#</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead className="text-right">Units</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dashboard.topProducts.map((product, index) => (
                  <TableRow key={product.productTitle}>
                    <TableCell>
                      <span
                        aria-hidden="true"
                        className="bg-muted text-muted-foreground flex size-6 items-center justify-center rounded-full text-xs font-semibold"
                      >
                        {index + 1}
                      </span>
                    </TableCell>
                    <TableCell className="max-w-56">
                      <span
                        className="block truncate font-medium"
                        title={product.productTitle}
                      >
                        {product.productTitle}
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-right">
                      {product.units} {product.units === 1 ? "unit" : "units"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </SectionCard>
      </div>

      <details className="group/more bg-card rounded-[12px] border">
        <summary className="hover-fine:hover:bg-muted/40 flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-[12px] px-4 py-3 sm:px-5 [&::-webkit-details-marker]:hidden">
          <span>
            <span className="block text-base font-semibold">More figures</span>
            <span className="text-muted-foreground block text-[13px]">
              Orders, revenue and stock totals
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className="text-muted-foreground size-5 shrink-0 transition-transform group-open/more:rotate-180 motion-reduce:transition-none"
          />
        </summary>
        <div className="border-t p-4 sm:p-5">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
            <StatCard
              icon={PackageX}
              label="Out of stock"
              value={attention.outOfStock}
              tone={attention.outOfStock > 0 ? "danger" : "default"}
              hint="Variants at zero."
              href="/admin/products?stock=out"
            />
            <StatCard
              icon={ShoppingBag}
              label="Orders today"
              value={dashboard.ordersToday}
              hint="Excluding cancelled"
            />
            <StatCard
              icon={CalendarDays}
              label="Orders, last 7 days"
              value={dashboard.orders7d}
              hint="Excluding cancelled"
            />
            <StatCard
              icon={Banknote}
              label="Revenue today"
              value={formatPrice(revenue.today)}
            />
            <StatCard
              icon={Banknote}
              label="Revenue, last 30 days"
              value={formatPrice(revenue.month)}
              hint={`${revenue.monthCount} ${revenue.monthCount === 1 ? "order" : "orders"}`}
            />
            <StatCard
              icon={Receipt}
              label="Average order, 30 days"
              value={formatPrice(revenue.aov30d)}
            />
          </div>
          <p className="text-muted-foreground mt-3 text-xs leading-5">
            Revenue counts orders currently PAID, PROCESSING, SHIPPED or
            DELIVERED, grouped by order date. Pending, cancelled and refunded
            orders are excluded. Windows include today.
          </p>
        </div>
      </details>
    </div>
  );
}
