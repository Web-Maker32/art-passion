import type { Metadata } from "next";
import Link from "next/link";
import { Printer } from "lucide-react";
import { requireAdmin } from "@/lib/admin-auth";
import {
  findOrdersWithSamePaymentReference,
  getAdminOrder,
} from "@/lib/queries/admin-orders";
import { formatAdminDateTime } from "@/lib/admin-format";
import {
  customisationLines,
  readCustomisationSummary,
} from "@/lib/customisation";
import { formatPrice, pluralize } from "@/lib/format";
import { formatPakistaniMobile } from "@/lib/phone";
import { buildWhatsAppLink } from "@/lib/whatsapp";
import { buttonVariants } from "@/components/ui/button";
import { OrderStatusBadge } from "@/components/admin/order-status-badge";
import { OrderStatusPanel } from "@/components/admin/order-status-panel";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { SectionCard } from "@/components/admin/admin-cards";
import { Chip } from "@/components/admin/chip";
import { GiftWrapBlock } from "@/components/admin/gift-wrap-block";
import { OrderStatusTimeline } from "@/components/admin/order-status-timeline";
import { ItemThumbnail } from "@/components/admin/item-thumbnail";
import { CustomisationList } from "@/components/storefront/customisation-list";
import { CopyButton } from "@/components/ui/copy-button";
import { DuplicatePaymentWarning } from "@/components/admin/duplicate-payment-warning";

export const metadata: Metadata = {
  title: "Order details",
  robots: { index: false, follow: false },
};

// Dynamic route + cacheComponents: the root layout's client header uses
// usePathname(), which blocks prerendering. Render this page at request time.
export const instant = false;

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex justify-between gap-4 py-1.5">
      <dt className="text-muted-foreground shrink-0">{label}</dt>
      <dd className="min-w-0 text-right font-medium break-words">{value}</dd>
    </div>
  );
}

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  await requireAdmin();
  const { orderNumber } = await params;
  const order = await getAdminOrder(orderNumber);

  if (!order) {
    return (
      <div className="space-y-4">
        <AdminPageHeader
          title="Order not found"
          description={
            <>
              No order matches{" "}
              <span className="text-foreground">{orderNumber}</span>.
            </>
          }
        />
        <Link
          className={buttonVariants({ variant: "outline" })}
          href="/admin/orders"
        >
          Back to orders
        </Link>
      </div>
    );
  }

  const samePaymentOrders = await findOrdersWithSamePaymentReference(
    order.paymentReference,
    order.orderNumber,
  );

  const address = [
    order.addressLine1,
    order.addressLine2,
    [order.city, order.province, order.postalCode, order.country]
      .filter(Boolean)
      .join(", "),
  ]
    .filter(Boolean)
    .join(", ");

  const whatsappMessage = [
    `Hello ${order.customerName}, this is Art Passion about your order ${order.orderNumber}.`,
    `Status: ${order.status}.`,
    `Total: ${formatPrice(order.total)}.`,
  ].join("\n");
  const whatsappHref = buildWhatsAppLink({
    number: order.customerPhone,
    message: whatsappMessage,
  });

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={order.orderNumber}
        description={`Placed ${formatAdminDateTime(order.createdAt)} (Asia/Karachi)`}
        actions={
          <>
            <OrderStatusBadge status={order.status} />
            <Link
              className={buttonVariants({ variant: "outline", size: "sm" })}
              href={`/admin/orders/${order.orderNumber}/print`}
              target="_blank"
            >
              <Printer aria-hidden="true" data-icon="inline-start" />
              Print packing slip
            </Link>
            <CopyButton text={order.orderNumber} label="Copy order number" />
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <SectionCard title="Items">
            <ul className="divide-y">
              {order.items.map((item) => (
                <li className="flex items-start gap-3 py-3" key={item.id}>
                  <ItemThumbnail
                    alt={item.thumbnail?.alt || item.productTitle}
                    url={item.thumbnail?.url}
                  />
                  <div className="min-w-0 flex-1">
                    <span className="block font-medium">
                      {item.productTitle}
                    </span>
                    <span className="text-muted-foreground text-sm">
                      {item.variantLabel} · Qty {item.quantity}
                    </span>
                    <CustomisationList
                      lines={customisationLines(
                        readCustomisationSummary(item.customisation),
                      )}
                    />
                    {item.madeToOrder && item.leadTimeDays !== null && (
                      <span className="text-muted-foreground block text-sm">
                        Made to order · {pluralize(item.leadTimeDays, "day")}
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {formatPrice(item.unitPrice * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-1 text-sm">
              <DetailRow label="Subtotal" value={formatPrice(order.subtotal)} />
              <DetailRow
                label="Delivery"
                value={order.shipping ? formatPrice(order.shipping) : "Free"}
              />
              {order.giftWrap && (
                <DetailRow
                  label="Gift wrapping"
                  value={formatPrice(order.giftWrapFee)}
                />
              )}
              <div className="mt-2 flex justify-between gap-4 border-t pt-3 text-base font-bold">
                <dt>Total</dt>
                <dd className="tabular-nums">{formatPrice(order.total)}</dd>
              </div>
            </dl>
          </SectionCard>

          <GiftWrapBlock
            giftNote={order.giftNote}
            giftWrap={order.giftWrap}
            giftWrapFee={order.giftWrapFee}
          />

          <SectionCard title="Customer and delivery">
            <dl className="divide-y text-sm">
              <DetailRow label="Name" value={order.customerName} />
              <DetailRow
                label="Phone"
                value={formatPakistaniMobile(order.customerPhone)}
              />
              <DetailRow label="Email" value={order.customerEmail ?? "—"} />
            </dl>
            <div className="mt-3">
              <p className="text-muted-foreground text-[13px]">
                Delivery address
              </p>
              <p className="mt-1 text-sm leading-6">{address}</p>
            </div>
            {whatsappHref && (
              <div className="mt-4 space-y-2">
                <a
                  className="bg-primary text-primary-foreground lift-sm press hover-fine:hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-11 w-full items-center justify-center rounded-md px-4 py-2 text-center font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
                  href={whatsappHref}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  Message customer on WhatsApp
                </a>
                <CopyButton text={whatsappMessage} label="Copy message" />
                <p className="text-muted-foreground text-xs">
                  Copying only prepares the text — nothing is sent until you
                  send it yourself.
                </p>
              </div>
            )}
          </SectionCard>

          <SectionCard title="Payment">
            <dl className="divide-y text-sm">
              <DetailRow
                label="Method"
                value={
                  order.paymentMethod === "WALLET_TRANSFER"
                    ? "Easypaisa wallet transfer"
                    : order.paymentMethod
                }
              />
              <DetailRow
                label="Reference"
                value={order.paymentReference ?? "—"}
              />
            </dl>
            <DuplicatePaymentWarning orderNumbers={samePaymentOrders} />
            {order.paymentReportedAt && (
              <div className="border-gold/30 bg-gold/10 mt-3 rounded-[8px] border p-3">
                <Chip tone="gold">Customer reported payment</Chip>
                <p className="mt-2 text-sm">
                  <span className="text-muted-foreground">Transaction ID:</span>{" "}
                  <span className="font-semibold">
                    {order.paymentReference ?? "—"}
                  </span>
                </p>
                {order.paymentNote && (
                  <p className="mt-1 text-sm">
                    <span className="text-muted-foreground">Note:</span>{" "}
                    {order.paymentNote}
                  </p>
                )}
                <p className="text-muted-foreground mt-1 text-xs">
                  Reported {formatAdminDateTime(order.paymentReportedAt)}
                </p>
              </div>
            )}
          </SectionCard>

          {order.orderNotes && (
            <SectionCard title="Order notes">
              <p className="text-sm leading-6 break-words whitespace-pre-line">
                {order.orderNotes}
              </p>
            </SectionCard>
          )}
        </div>

        <aside className="order-first min-w-0 space-y-6 lg:order-none">
          <SectionCard title="Status">
            <OrderStatusPanel
              orderNumber={order.orderNumber}
              status={order.status}
            />
          </SectionCard>

          <SectionCard title="Timeline">
            <OrderStatusTimeline order={order} />
            <h3 className="mt-5 border-t pt-4 text-sm font-semibold">
              Change history
            </h3>
            {order.events.length === 0 ? (
              <p className="text-muted-foreground mt-2 text-sm">
                No changes recorded yet.
              </p>
            ) : (
              <ol className="mt-3 space-y-3">
                {order.events.map((event) => (
                  <li className="border-gold/40 border-l-2 pl-4" key={event.id}>
                    <p className="text-sm font-medium">
                      {event.fromStatus && event.toStatus
                        ? `${event.fromStatus} → ${event.toStatus}`
                        : event.type}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {formatAdminDateTime(event.createdAt)}
                    </p>
                    {event.note && (
                      <p className="text-muted-foreground mt-1 text-sm">
                        {event.note}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </SectionCard>

          <SectionCard title="Tracking">
            <dl className="divide-y text-sm">
              <DetailRow label="Courier" value={order.courierName ?? "—"} />
              <DetailRow label="Tracking" value={order.trackingNumber ?? "—"} />
            </dl>
          </SectionCard>
        </aside>
      </div>
    </div>
  );
}
