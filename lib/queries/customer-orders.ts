import "server-only";

import { io } from "next/cache";
import type { OrderStatus } from "@/generated/prisma/client";
import { getCurrentCustomer } from "@/lib/customer-auth";
import {
  customisationLines,
  readCustomisationSummary,
  type CustomisationLine,
} from "@/lib/customisation";
import { prisma } from "@/lib/db";

/**
 * Data access for the account pages. Every exported function resolves the
 * logged-in customer itself and filters by that customer's id, so no caller
 * can read another customer's orders by passing an id or an order number.
 */

export type CustomerOrderSummary = {
  orderNumber: string;
  createdAt: Date;
  status: OrderStatus;
  total: number;
  itemCount: number;
  firstItemTitle: string | null;
};

export const CUSTOMER_ORDER_HISTORY_LIMIT = 50;

export async function getMyOrders(): Promise<CustomerOrderSummary[]> {
  const customer = await getCurrentCustomer();
  if (!customer) return [];
  await io();
  const orders = await prisma.order.findMany({
    where: { customerId: customer.id },
    orderBy: { createdAt: "desc" },
    take: CUSTOMER_ORDER_HISTORY_LIMIT,
    select: {
      orderNumber: true,
      createdAt: true,
      status: true,
      total: true,
      items: { select: { productTitle: true, quantity: true } },
    },
  });
  return orders.map((order) => ({
    orderNumber: order.orderNumber,
    createdAt: order.createdAt,
    status: order.status,
    total: order.total,
    itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
    firstItemTitle: order.items[0]?.productTitle ?? null,
  }));
}

export type CustomerOrderItem = {
  id: string;
  productTitle: string;
  productSlug: string | null;
  variantLabel: string;
  customisation: CustomisationLine[];
  quantity: number;
  unitPrice: number;
  leadTimeDays: number | null;
  imageUrl: string | null;
  imageAlt: string;
};

export type CustomerOrderDetail = {
  orderNumber: string;
  createdAt: Date;
  status: OrderStatus;
  subtotal: number;
  shipping: number;
  giftWrap: boolean;
  giftWrapFee: number;
  total: number;
  customerName: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  province: string;
  postalCode: string | null;
  country: string;
  giftNote: string | null;
  courierName: string | null;
  trackingNumber: string | null;
  paymentReportedAt: Date | null;
  paidAt: Date | null;
  shippedAt: Date | null;
  deliveredAt: Date | null;
  cancelledAt: Date | null;
  items: CustomerOrderItem[];
};

/** The order, if it belongs to the logged-in customer; otherwise null. */
export async function getMyOrder(
  orderNumber: string,
): Promise<CustomerOrderDetail | null> {
  const customer = await getCurrentCustomer();
  if (!customer) return null;
  await io();
  const order = await prisma.order.findFirst({
    where: { orderNumber, customerId: customer.id },
    include: { items: true },
  });
  if (!order) return null;

  // Order items keep a copy of the title and price. The picture comes from
  // the product, when its variant still exists.
  const variantIds = order.items
    .map((item) => item.variantId)
    .filter((id): id is string => Boolean(id));
  const variants = variantIds.length
    ? await prisma.variant.findMany({
        where: { id: { in: variantIds } },
        select: {
          id: true,
          product: {
            select: {
              slug: true,
              status: true,
              images: {
                orderBy: [{ isPrimary: "desc" }, { position: "asc" }],
                take: 1,
                select: { url: true, alt: true },
              },
            },
          },
        },
      })
    : [];
  const byVariant = new Map(variants.map((variant) => [variant.id, variant]));

  return {
    orderNumber: order.orderNumber,
    createdAt: order.createdAt,
    status: order.status,
    subtotal: order.subtotal,
    shipping: order.shipping,
    giftWrap: order.giftWrap,
    giftWrapFee: order.giftWrapFee,
    total: order.total,
    customerName: order.customerName,
    addressLine1: order.addressLine1,
    addressLine2: order.addressLine2,
    city: order.city,
    province: order.province,
    postalCode: order.postalCode,
    country: order.country,
    giftNote: order.giftNote,
    courierName: order.courierName,
    trackingNumber: order.trackingNumber,
    paymentReportedAt: order.paymentReportedAt,
    paidAt: order.paidAt,
    shippedAt: order.shippedAt,
    deliveredAt: order.deliveredAt,
    cancelledAt: order.cancelledAt,
    items: order.items.map((item) => {
      const product = item.variantId
        ? byVariant.get(item.variantId)?.product
        : undefined;
      const image = product?.images[0];
      return {
        id: item.id,
        productTitle: item.productTitle,
        productSlug: product?.status === "PUBLISHED" ? product.slug : null,
        variantLabel: item.variantLabel,
        customisation: customisationLines(
          readCustomisationSummary(item.customisation),
        ),
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        leadTimeDays: item.leadTimeDays,
        imageUrl: image?.url ?? null,
        imageAlt: image?.alt || item.productTitle,
      };
    }),
  };
}
