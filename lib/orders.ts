import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import type { CheckoutFormData } from "@/lib/checkout-schema";
import { generateOrderAccessToken } from "@/lib/crypto";
import {
  activeCustomisation,
  readCustomisationChoices,
  resolveCustomisation,
  type CustomisationSummary,
} from "@/lib/customisation";
import { calculateShippingFee } from "@/lib/shipping";
import { siteConfig } from "@/lib/site-config";

type PricedLine = {
  unitPrice: number;
  quantity: number;
};

/**
 * Order totals in whole rupees. Free delivery is judged on the product
 * subtotal only, so gift wrapping never tips an order into free delivery.
 * The gift wrap fee is applied once per order when chosen.
 */
export function calculateOrderTotals(
  lines: readonly PricedLine[],
  { giftWrap = false, giftWrapFee = 0 }: { giftWrap?: boolean; giftWrapFee?: number } = {},
) {
  if (lines.length === 0) {
    throw new RangeError("An order must contain at least one item.");
  }
  if (!Number.isSafeInteger(giftWrapFee) || giftWrapFee < 0) {
    throw new RangeError("The gift wrap fee must be a whole number of rupees.");
  }

  const subtotal = lines.reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0,
  );
  const shipping = calculateShippingFee(subtotal);
  const wrapFee = giftWrap ? giftWrapFee : 0;
  return {
    subtotal,
    shipping,
    giftWrapFee: wrapFee,
    total: subtotal + shipping + wrapFee,
  };
}

export type OrderCreationResult =
  | { status: "created"; orderNumber: string; accessToken: string }
  | { status: "duplicate"; orderNumber: string }
  | { status: "rejected"; reason: "empty" | "review" | "stock" };

class CheckoutRejected extends Error {
  constructor(readonly reason: "empty" | "review" | "stock") {
    super(reason);
  }
}

const cartLineInclude = {
  variant: { include: { product: true } },
} satisfies Prisma.CartItemInclude;

type StoredCartLine = Prisma.CartItemGetPayload<{
  include: typeof cartLineInclude;
}>;

type CheckoutLine = Pick<StoredCartLine, "variantId" | "quantity" | "variant"> & {
  /** Whole rupees, always from the database, including any extras. */
  unitPrice: number;
  customisation: CustomisationSummary | null;
};

/**
 * Prices a customised cart line from the product's current setup. Choices that
 * are no longer offered send the customer back to review the cart.
 */
function priceCustomisedLine(
  item: Omit<StoredCartLine, "unitPrice" | "id"> & { choices: unknown },
): CheckoutLine {
  const { variantId, quantity, variant } = item;
  const choices = readCustomisationChoices(item.choices);
  const resolved =
    choices &&
    resolveCustomisation(
      activeCustomisation(variant.product),
      choices,
      variant.price,
    );
  if (!resolved) throw new CheckoutRejected("review");
  return {
    variantId,
    quantity,
    variant,
    unitPrice: resolved.unitPrice,
    customisation: resolved.summary,
  };
}

const orderYearFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Karachi",
  year: "numeric",
});

export function getOrderYear(now: Date = new Date()): number {
  return Number(orderYearFormatter.format(now));
}

async function lockCart(
  transaction: Prisma.TransactionClient,
  cartId: string,
): Promise<void> {
  await transaction.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "Cart" WHERE "id" = ${cartId} FOR UPDATE
  `;
}

async function nextOrderNumber(
  transaction: Prisma.TransactionClient,
  year: number,
): Promise<string> {
  const rows = await transaction.$queryRaw<Array<{ value: number }>>`
    INSERT INTO "OrderCounter" ("year", "value")
    VALUES (${year}, 1)
    ON CONFLICT ("year") DO UPDATE
      SET "value" = "OrderCounter"."value" + 1
    RETURNING "value"
  `;
  const value = rows[0]?.value;
  if (!Number.isInteger(value) || value < 1) {
    throw new Error("The order counter did not return a valid value.");
  }
  return `AP-${year}-${String(value).padStart(4, "0")}`;
}

export async function findOrderByIdempotencyKey(
  idempotencyKey: string,
): Promise<{ orderNumber: string } | null> {
  return prisma.order.findUnique({
    where: { idempotencyKey },
    select: { orderNumber: true },
  });
}

export async function createOrderFromCart(
  data: CheckoutFormData,
  cartId: string | null,
  /** The logged-in customer, if any. Guest orders pass null. */
  customerId: string | null = null,
): Promise<OrderCreationResult> {
  const existing = await findOrderByIdempotencyKey(data.idempotencyKey);
  if (existing) {
    return { status: "duplicate", orderNumber: existing.orderNumber };
  }

  const { rawToken, tokenHash } = generateOrderAccessToken();

  try {
    return await prisma.$transaction(async (transaction) => {
      const retriedOrder = await transaction.order.findUnique({
        where: { idempotencyKey: data.idempotencyKey },
        select: { orderNumber: true },
      });
      if (retriedOrder) {
        return { status: "duplicate", orderNumber: retriedOrder.orderNumber };
      }
      if (!cartId) throw new CheckoutRejected("empty");

      await lockCart(transaction, cartId);

      const cart = await transaction.cart.findUnique({
        where: { id: cartId },
        include: {
          items: { include: cartLineInclude },
          customisedItems: {
            include: cartLineInclude,
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          },
        },
      });
      if (!cart || cart.items.length + cart.customisedItems.length === 0) {
        throw new CheckoutRejected("empty");
      }

      const lines: CheckoutLine[] = [
        ...cart.items.map(({ variantId, quantity, variant }) => ({
          variantId,
          quantity,
          variant,
          unitPrice: variant.price,
          customisation: null,
        })),
        ...cart.customisedItems.map(priceCustomisedLine),
      ];

      // Lines with different choices share one variant's stock.
      const quantityByVariant = new Map<string, number>();
      for (const { variantId, quantity } of lines) {
        quantityByVariant.set(
          variantId,
          (quantityByVariant.get(variantId) ?? 0) + quantity,
        );
      }
      for (const { variant, variantId } of lines) {
        if (variant.product.status !== "PUBLISHED") {
          throw new CheckoutRejected("review");
        }
        if (
          !variant.product.madeToOrder &&
          variant.stock < (quantityByVariant.get(variantId) ?? 0)
        ) {
          throw new CheckoutRejected("review");
        }
      }

      await transaction.$queryRaw`
        SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(48201937)) AS advisory
      `;

      const latestRetry = await transaction.order.findUnique({
        where: { idempotencyKey: data.idempotencyKey },
        select: { orderNumber: true },
      });
      if (latestRetry) {
        return { status: "duplicate", orderNumber: latestRetry.orderNumber };
      }

      const totals = calculateOrderTotals(
        lines,
        { giftWrap: data.giftWrap, giftWrapFee: siteConfig.giftWrapFee },
      );
      const orderNumber = await nextOrderNumber(transaction, getOrderYear());

      for (const item of lines) {
        if (item.variant.product.madeToOrder) continue;

        const decrement = await transaction.variant.updateMany({
          where: {
            id: item.variantId,
            stock: { gte: item.quantity },
            product: { is: { status: "PUBLISHED" } },
          },
          data: { stock: { decrement: item.quantity } },
        });
        if (decrement.count !== 1) {
          throw new CheckoutRejected("stock");
        }
      }

      await transaction.order.create({
        data: {
          orderNumber,
          status: "PENDING",
          paymentMethod: "WALLET_TRANSFER",
          accessTokenHash: tokenHash,
          idempotencyKey: data.idempotencyKey,
          subtotal: totals.subtotal,
          shipping: totals.shipping,
          total: totals.total,
          giftWrap: data.giftWrap,
          giftWrapFee: totals.giftWrapFee,
          customerName: data.fullName,
          customerEmail: data.email || null,
          customerPhone: data.mobileNumber,
          addressLine1: data.deliveryAddress,
          city: data.city,
          province: data.province,
          postalCode: data.postalCode || null,
          country: "Pakistan",
          giftNote: data.giftNote || null,
          orderNotes: data.orderNotes || null,
          customerId,
          items: {
            create: lines.map((item) => ({
              variantId: item.variantId,
              madeToOrder: item.variant.product.madeToOrder,
              productTitle: item.variant.product.title,
              variantLabel: item.variant.label,
              unitPrice: item.unitPrice,
              quantity: item.quantity,
              // A copy of the names and prices, so later product edits never
              // change this order. Left empty for standard items.
              ...(item.customisation
                ? { customisation: item.customisation }
                : {}),
              leadTimeDays: item.variant.product.madeToOrder
                ? item.variant.product.leadTimeDays
                : null,
            })),
          },
        },
      });

      await transaction.cartItem.deleteMany({ where: { cartId } });
      await transaction.customisedCartItem.deleteMany({ where: { cartId } });
      return { status: "created", orderNumber, accessToken: rawToken };
    });
  } catch (error) {
    if (error instanceof CheckoutRejected) {
      return { status: "rejected", reason: error.reason };
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const duplicate = await findOrderByIdempotencyKey(data.idempotencyKey);
      if (duplicate) {
        return { status: "duplicate", orderNumber: duplicate.orderNumber };
      }
    }
    throw error;
  }
}
