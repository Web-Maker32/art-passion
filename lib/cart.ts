import "server-only";

import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import {
  addQuantityWithinLimits,
  buildCartView,
  maxQuantityBesideOtherLines,
} from "@/lib/cart-domain";
import { isVariantAvailable } from "@/lib/availability";
import {
  activeCustomisation,
  hasCustomisationChoices,
  readCustomisationChoices,
  resolveCustomisation,
  type CustomisationChoices,
} from "@/lib/customisation";
import { emptyCartView } from "@/lib/cart-types";
import type { CartActionResult, CartView } from "@/lib/cart-types";

const cartCookieName = "ap_cart";
const cartCookieMaxAge = 60 * 60 * 24 * 30;

/** Keeps one cart from growing without limit through different choices. */
export const MAX_CUSTOMISED_LINES = 30;

const variantInclude = {
  variant: {
    include: {
      product: {
        include: {
          images: {
            orderBy: { position: "asc" },
            take: 1,
            select: { url: true, alt: true },
          },
        },
      },
    },
  },
} satisfies Prisma.CartItemInclude;

const cartInclude = {
  items: { include: variantInclude },
  customisedItems: {
    include: variantInclude,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  },
} satisfies Prisma.CartInclude;

type CartRecord = Prisma.CartGetPayload<{ include: typeof cartInclude }>;

function getCookieSecret(): string {
  const secret = process.env.CART_COOKIE_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("CART_COOKIE_SECRET must be configured with at least 32 characters.");
  }
  return secret;
}

function signToken(token: string): string {
  return createHmac("sha256", getCookieSecret()).update(token).digest("hex");
}

function parseSignedToken(value: string | undefined): string | null {
  if (!value) return null;
  const match = /^([0-9a-f-]{36})\.([0-9a-f]{64})$/i.exec(value);
  if (!match) return null;

  const [, token, signature] = match;
  const expected = Buffer.from(signToken(token), "hex");
  const actual = Buffer.from(signature, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected)
    ? token
    : null;
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function createSignedToken(): { token: string; value: string } {
  const token = randomUUID();
  return { token, value: `${token}.${signToken(token)}` };
}

function toCartView(cart: CartRecord) {
  // unitPrice is only a comparison snapshot; Phase 4 checkout must recalculate
  // totals from current database prices and never use this field for charging.
  return buildCartView(cart.id, [...cart.items, ...cart.customisedItems]);
}

async function readCart(token: string): Promise<CartRecord | null> {
  return prisma.cart.findUnique({
    where: { token: hashToken(token) },
    include: cartInclude,
  });
}

async function lockCart(
  transaction: Prisma.TransactionClient,
  cartId: string,
): Promise<void> {
  await transaction.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "Cart" WHERE "id" = ${cartId} FOR UPDATE
  `;
}

/**
 * Equal choices give equal keys, so they share one cart line. Sorted, so the
 * key stays the same when the admin reorders the product's options.
 */
export function customisationKey(choices: CustomisationChoices): string {
  return createHash("sha256")
    .update(
      JSON.stringify([
        choices.colour,
        choices.items.map(({ name, swap }) => JSON.stringify([name, swap])).sort(),
        [...choices.extras].sort(),
        choices.note,
      ]),
    )
    .digest("hex");
}

/** How many of one variant the cart holds, over standard and customised lines. */
async function variantQuantityInCart(
  transaction: Prisma.TransactionClient,
  cartId: string,
  variantId: string,
): Promise<number> {
  const where = { cartId, variantId };
  const standard = await transaction.cartItem.aggregate({
    where,
    _sum: { quantity: true },
  });
  const customised = await transaction.customisedCartItem.aggregate({
    where,
    _sum: { quantity: true },
  });
  return (standard._sum.quantity ?? 0) + (customised._sum.quantity ?? 0);
}

export async function getCart(): Promise<CartView> {
  const cookieStore = await cookies();
  const token = parseSignedToken(cookieStore.get(cartCookieName)?.value);
  if (!token) return emptyCartView();

  // Opening a Neon connection calls randomBytes, which Next.js forbids while
  // prerendering, so wait for request time before querying.
  await io();
  const cart = await readCart(token);
  return cart ? toCartView(cart) : emptyCartView();
}

export async function getCurrentCartIdForCheckout(): Promise<string | null> {
  const cookieStore = await cookies();
  const token = parseSignedToken(cookieStore.get(cartCookieName)?.value);
  if (!token) return null;

  const cart = await prisma.cart.findUnique({
    where: { token: hashToken(token) },
    select: { id: true },
  });
  return cart?.id ?? null;
}

export async function clearCartCookieAfterCheckout(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(cartCookieName);
}

export async function addItem(
  variantId: string,
  requestedQuantity: number,
  requestedChoices?: CustomisationChoices,
): Promise<CartActionResult> {
  if (!variantId || !Number.isInteger(requestedQuantity) || requestedQuantity < 1 || requestedQuantity > 20) {
    return { ok: false, message: "Choose a quantity from 1 to 20.", cart: await getCart() };
  }

  const cookieStore = await cookies();
  const existingToken = parseSignedToken(cookieStore.get(cartCookieName)?.value);
  const signed = existingToken
    ? { token: existingToken, value: null }
    : createSignedToken();

  const outcome = await prisma.$transaction(async (transaction) => {
    const variant = await transaction.variant.findUnique({
      where: { id: variantId },
      select: {
        id: true,
        price: true,
        stock: true,
        product: {
          select: {
            status: true,
            madeToOrder: true,
            customisable: true,
            customisation: true,
          },
        },
      },
    });
    if (!variant || variant.product.status !== "PUBLISHED") {
      return { ok: false, message: "This product is no longer available." };
    }
    const availability = {
      madeToOrder: variant.product.madeToOrder,
      stock: variant.stock,
    };
    if (!isVariantAvailable(availability)) {
      return { ok: false, message: "This variant is out of stock." };
    }

    // Opening Customise without choosing anything buys the standard product.
    const customised =
      requestedChoices && hasCustomisationChoices(requestedChoices)
        ? resolveCustomisation(
            activeCustomisation(variant.product),
            requestedChoices,
            variant.price,
          )
        : undefined;
    if (customised === null) {
      return {
        ok: false,
        message:
          "The Customise options have changed. Refresh the page and choose again.",
      };
    }

    const cart = await transaction.cart.upsert({
      where: { token: hashToken(signed.token) },
      update: {},
      create: { token: hashToken(signed.token) },
      select: { id: true },
    });
    await lockCart(transaction, cart.id);

    const standardWhere = {
      cartId_variantId: { cartId: cart.id, variantId: variant.id },
    };
    const customisedWhere = customised && {
      cartId_variantId_choicesKey: {
        cartId: cart.id,
        variantId: variant.id,
        choicesKey: customisationKey(customised.choices),
      },
    };
    const previous = customisedWhere
      ? await transaction.customisedCartItem.findUnique({
          where: customisedWhere,
          select: { quantity: true },
        })
      : await transaction.cartItem.findUnique({
          where: standardWhere,
          select: { quantity: true },
        });
    const previousQuantity = previous?.quantity ?? 0;
    const otherLinesQuantity =
      (await variantQuantityInCart(transaction, cart.id, variant.id)) -
      previousQuantity;
    const { quantity, clamped } = addQuantityWithinLimits(
      previousQuantity,
      requestedQuantity,
      variant.stock - otherLinesQuantity,
      variant.product.madeToOrder,
    );
    if (quantity < 1) {
      return {
        ok: false,
        message:
          otherLinesQuantity > 0
            ? `Only ${variant.stock} in stock, and your cart already has ${otherLinesQuantity}.`
            : `Only ${variant.stock} in stock.`,
      };
    }

    if (customised && customisedWhere) {
      if (!previous) {
        const lines = await transaction.customisedCartItem.count({
          where: { cartId: cart.id },
        });
        if (lines >= MAX_CUSTOMISED_LINES) {
          return {
            ok: false,
            message: `Your cart can hold up to ${MAX_CUSTOMISED_LINES} different customised items.`,
          };
        }
      }
      await transaction.customisedCartItem.upsert({
        where: customisedWhere,
        update: { quantity, unitPrice: customised.unitPrice },
        create: {
          ...customisedWhere.cartId_variantId_choicesKey,
          choices: customised.choices,
          quantity,
          unitPrice: customised.unitPrice,
        },
      });
    } else {
      await transaction.cartItem.upsert({
        where: standardWhere,
        update: { quantity, unitPrice: variant.price },
        create: {
          cartId: cart.id,
          variantId: variant.id,
          quantity,
          unitPrice: variant.price,
        },
      });
    }

    return {
      ok: true,
      message: clamped
        ? `Quantity adjusted to ${quantity} based on available stock.`
        : "Added to cart.",
    };
  });

  if (signed.value && outcome.ok) {
    cookieStore.set(cartCookieName, signed.value, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: cartCookieMaxAge,
    });
  }

  return { ...outcome, cart: await getCart() };
}

export async function updateItem(
  itemId: string,
  requestedQuantity: number,
): Promise<CartActionResult> {
  if (!itemId || !Number.isInteger(requestedQuantity) || requestedQuantity < 0 || requestedQuantity > 20) {
    return { ok: false, message: "Choose a quantity from 0 to 20.", cart: await getCart() };
  }

  const cookieStore = await cookies();
  const token = parseSignedToken(cookieStore.get(cartCookieName)?.value);
  if (!token) {
    return { ok: false, message: "Your cart could not be found.", cart: emptyCartView() };
  }

  const outcome = await prisma.$transaction(async (transaction) => {
    const cart = await transaction.cart.findUnique({
      where: { token: hashToken(token) },
      select: { id: true },
    });
    if (!cart) return { ok: false, message: "Your cart could not be found." };
    await lockCart(transaction, cart.id);

    const lineQuery = {
      where: { id: itemId, cartId: cart.id },
      include: {
        variant: {
          select: {
            price: true,
            stock: true,
            product: {
              select: {
                status: true,
                madeToOrder: true,
                customisable: true,
                customisation: true,
              },
            },
          },
        },
      },
    } as const;
    const standardItem = await transaction.cartItem.findFirst(lineQuery);
    const customisedItem = standardItem
      ? null
      : await transaction.customisedCartItem.findFirst(lineQuery);
    const item = standardItem ?? customisedItem;
    if (!item) return { ok: false, message: "This cart item no longer exists." };

    if (requestedQuantity === 0) {
      const where = { id: itemId, cartId: cart.id };
      if (customisedItem) await transaction.customisedCartItem.deleteMany({ where });
      else await transaction.cartItem.deleteMany({ where });
      return { ok: true, message: "Item removed from cart." };
    }

    if (
      item.variant.product.status !== "PUBLISHED" ||
      !isVariantAvailable({
        madeToOrder: item.variant.product.madeToOrder,
        stock: item.variant.stock,
      })
    ) {
      return { ok: false, message: "This item is no longer available." };
    }

    let unitPrice = item.variant.price;
    if (customisedItem) {
      const choices = readCustomisationChoices(customisedItem.choices);
      const resolved =
        choices &&
        resolveCustomisation(
          activeCustomisation(item.variant.product),
          choices,
          item.variant.price,
        );
      if (!resolved) {
        return {
          ok: false,
          message:
            "The options for this item have changed. Remove it, then choose again on the product page.",
        };
      }
      unitPrice = resolved.unitPrice;
    }

    const otherLinesQuantity =
      (await variantQuantityInCart(transaction, cart.id, item.variantId)) -
      item.quantity;
    // At least 1, so a line can always be reduced even while other lines of the
    // same variant take all the stock. The cart page still blocks checkout.
    const quantity = Math.min(
      requestedQuantity,
      Math.max(
        1,
        maxQuantityBesideOtherLines(
          {
            madeToOrder: item.variant.product.madeToOrder,
            stock: item.variant.stock,
          },
          otherLinesQuantity,
        ),
      ),
    );
    const change = { where: { id: item.id }, data: { quantity, unitPrice } };
    if (customisedItem) await transaction.customisedCartItem.update(change);
    else await transaction.cartItem.update(change);

    return {
      ok: true,
      message:
        quantity < requestedQuantity
          ? `Quantity adjusted to ${quantity} based on available stock.`
          : "Cart updated.",
    };
  });

  return { ...outcome, cart: await getCart() };
}

export async function removeItem(itemId: string): Promise<CartActionResult> {
  if (!itemId) {
    return { ok: false, message: "Choose a cart item to remove.", cart: await getCart() };
  }

  const cookieStore = await cookies();
  const token = parseSignedToken(cookieStore.get(cartCookieName)?.value);
  if (!token) {
    return { ok: false, message: "Your cart could not be found.", cart: emptyCartView() };
  }

  const outcome = await prisma.$transaction(async (transaction) => {
    const cart = await transaction.cart.findUnique({
      where: { token: hashToken(token) },
      select: { id: true },
    });
    if (!cart) return { ok: false, message: "Your cart could not be found." };
    await lockCart(transaction, cart.id);

    const where = { id: itemId, cartId: cart.id };
    const standard = await transaction.cartItem.deleteMany({ where });
    const customised = await transaction.customisedCartItem.deleteMany({ where });
    return standard.count + customised.count > 0
      ? { ok: true, message: "Item removed from cart." }
      : { ok: false, message: "This cart item no longer exists." };
  });

  return { ...outcome, cart: await getCart() };
}

export async function clearCart(): Promise<CartActionResult> {
  const cookieStore = await cookies();
  const token = parseSignedToken(cookieStore.get(cartCookieName)?.value);
  if (!token) {
    return { ok: true, message: "Your cart is already empty.", cart: emptyCartView() };
  }

  const outcome = await prisma.$transaction(async (transaction) => {
    const cart = await transaction.cart.findUnique({
      where: { token: hashToken(token) },
      select: { id: true },
    });
    if (!cart) return { ok: true, message: "Your cart is already empty." };
    await lockCart(transaction, cart.id);
    await transaction.cartItem.deleteMany({ where: { cartId: cart.id } });
    await transaction.customisedCartItem.deleteMany({
      where: { cartId: cart.id },
    });
    return { ok: true, message: "Cart cleared." };
  });

  return { ...outcome, cart: await getCart() };
}
