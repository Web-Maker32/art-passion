import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MapPin, MessageCircle, NotebookPen, Truck } from "lucide-react";
import { Callout } from "@/components/content/callout";
import { OrderTimeline } from "@/components/account/order-timeline";
import { Container } from "@/components/storefront/container";
import { CustomisationList } from "@/components/storefront/customisation-list";
import {
  orderStatusBadgeVariants,
  orderStatusLabels,
} from "@/components/storefront/order-status-tracker";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "cn";
import { requireCustomer } from "@/lib/customer-auth";
import { formatOrderDate, isoDate } from "@/lib/customer-dates";
import { formatPrice, pluralize } from "@/lib/format";
import { isUnoptimizedImageSrc } from "@/lib/image-src";
import { getMyOrder } from "@/lib/queries/customer-orders";
import { siteConfig } from "@/lib/site-config";
import { buildWhatsAppLink } from "@/lib/whatsapp";

export const metadata: Metadata = {
  title: "Order details",
  robots: { index: false, follow: false },
};

export const instant = false;

const cardClass = "ring-border rounded-2xl py-0";
const headingClass = "font-heading text-xl font-semibold";

export default async function AccountOrderPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const { orderNumber } = await params;
  await requireCustomer(`/account/orders/${encodeURIComponent(orderNumber)}`);
  // Only finds the order if it belongs to the logged-in customer. Someone
  // else's order and an unknown number both give the same 404.
  const order = await getMyOrder(orderNumber);
  if (!order) notFound();

  const whatsappHref = buildWhatsAppLink({
    number: siteConfig.whatsappNumber,
    message: `Hello Art Passion! I have a question about my order ${order.orderNumber}.`,
  });
  const address = [
    order.addressLine1,
    order.addressLine2,
    [order.city, order.province, order.postalCode, order.country]
      .filter(Boolean)
      .join(", "),
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <Container className="py-8 sm:py-12">
      <div className="mx-auto max-w-4xl">
        <Link
          className="text-muted-foreground hover-fine:hover:text-foreground focus-visible:outline-ring -ml-1 inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
          href="/account"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          All orders
        </Link>

        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-heading text-h2 font-bold tabular-nums">
              Order {order.orderNumber}
            </h1>
            <p className="text-muted-foreground mt-1.5">
              Placed{" "}
              <time dateTime={isoDate(order.createdAt)}>
                {formatOrderDate(order.createdAt)}
              </time>
            </p>
          </div>
          <Badge className="mt-1 h-7 px-3 text-sm" variant={orderStatusBadgeVariants[order.status]}>
            {orderStatusLabels[order.status]}
          </Badge>
        </div>

        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 space-y-6">
            <Card className={cardClass}>
              <CardContent className="p-5 sm:p-6">
                <h2 className={headingClass}>Items</h2>
                <ul className="border-silver mt-4 divide-y border-y">
                  {order.items.map((item) => {
                    const src = item.imageUrl || "/placeholder.svg";
                    const title = item.productSlug ? (
                      <Link
                        className="hover-fine:hover:underline focus-visible:outline-ring rounded-sm underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
                        href={`/products/${item.productSlug}`}
                      >
                        {item.productTitle}
                      </Link>
                    ) : (
                      item.productTitle
                    );
                    return (
                      <li className="flex items-center gap-4 py-4" key={item.id}>
                        <div className="bg-muted relative size-16 shrink-0 overflow-hidden rounded-xl sm:size-20">
                          <Image
                            alt={item.imageAlt}
                            className="object-cover"
                            fill
                            sizes="80px"
                            src={src}
                            unoptimized={isUnoptimizedImageSrc(src)}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-medium [overflow-wrap:anywhere]">{title}</p>
                          <p className="text-muted-foreground text-sm">
                            {item.variantLabel} · Qty {item.quantity}
                          </p>
                          <CustomisationList lines={item.customisation} />
                          {item.leadTimeDays !== null ? (
                            <p className="text-muted-foreground text-sm">
                              Made to order · {pluralize(item.leadTimeDays, "day")}
                            </p>
                          ) : null}
                        </div>
                        <p className="shrink-0 font-semibold tabular-nums">
                          {formatPrice(item.unitPrice * item.quantity)}
                        </p>
                      </li>
                    );
                  })}
                </ul>
                <dl className="mt-4 space-y-2 text-sm">
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Subtotal</dt>
                    <dd className="font-semibold tabular-nums">{formatPrice(order.subtotal)}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Delivery</dt>
                    <dd className="font-semibold tabular-nums">
                      {order.shipping ? formatPrice(order.shipping) : "Free"}
                    </dd>
                  </div>
                  {order.giftWrap ? (
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">Gift wrapping</dt>
                      <dd className="font-semibold tabular-nums">{formatPrice(order.giftWrapFee)}</dd>
                    </div>
                  ) : null}
                  <div className="border-silver flex justify-between gap-4 border-t pt-3 text-base font-bold">
                    <dt>Total</dt>
                    <dd className="tabular-nums">{formatPrice(order.total)}</dd>
                  </div>
                </dl>
              </CardContent>
            </Card>

            <Card className={cardClass}>
              <CardContent className="space-y-5 p-5 sm:p-6">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <MapPin aria-hidden="true" className="text-gold-text dark:text-gold-light size-4" />
                    Delivery address
                  </h2>
                  <p className="text-muted-foreground mt-1.5 text-sm leading-6">
                    {order.customerName}, {address}
                  </p>
                </div>
                {order.courierName || order.trackingNumber ? (
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-semibold">
                      <Truck aria-hidden="true" className="text-gold-text dark:text-gold-light size-4" />
                      Tracking
                    </h2>
                    <p className="text-muted-foreground mt-1.5 text-sm leading-6">
                      {[order.courierName, order.trackingNumber].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                ) : null}
                {order.giftNote ? (
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-semibold">
                      <NotebookPen aria-hidden="true" className="text-gold-text dark:text-gold-light size-4" />
                      Gift message
                    </h2>
                    <p className="text-muted-foreground mt-1.5 text-sm leading-6 whitespace-pre-line">
                      {order.giftNote}
                    </p>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </div>

          <aside className="space-y-6 lg:sticky lg:top-28">
            <Card className={cardClass}>
              <CardContent className="p-5 sm:p-6">
                <h2 className={cn(headingClass, "mb-5")}>Status</h2>
                <OrderTimeline order={order} />
              </CardContent>
            </Card>

            {order.status === "PENDING" ? (
              <Callout>
                <p>
                  We are waiting for your Easypaisa payment of{" "}
                  {formatPrice(order.total)}. See{" "}
                  <Link
                    className="font-semibold underline underline-offset-4"
                    href="/payment-info"
                  >
                    how to pay
                  </Link>{" "}
                  and send the screenshot on WhatsApp with your order number.
                </p>
              </Callout>
            ) : null}

            {whatsappHref ? (
              <a
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "focus-visible:outline-ring h-12 w-full focus-visible:outline-2 focus-visible:outline-offset-2",
                )}
                href={whatsappHref}
                rel="noopener noreferrer"
                target="_blank"
              >
                <MessageCircle aria-hidden="true" className="size-5" />
                WhatsApp us about this order
              </a>
            ) : null}
          </aside>
        </div>
      </div>
    </Container>
  );
}
