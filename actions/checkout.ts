"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { checkoutSchema } from "@/lib/checkout-schema";
import {
  clearCartCookieAfterCheckout,
  getCurrentCartIdForCheckout,
} from "@/lib/cart";
import { getCurrentCustomer } from "@/lib/customer-auth";
import { setLastOrderCookie, setOrderAccessCookie } from "@/lib/order-access";
import { notifyOwnerOfNewOrder } from "@/lib/email/notify-owner";
import { createOrderFromCart, findOrderByIdempotencyKey } from "@/lib/orders";
import { consumeRateLimit } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";

export type CheckoutActionResult =
  | { success: true; orderNumber: string; accessToken: string }
  | {
      success: false;
      message: string;
      fieldErrors?: Record<string, string>;
      retryAfterSeconds?: number;
      orderNumber?: string;
    };

const idempotencyKeySchema = z.string().uuid();
const duplicateMessage =
  "This checkout was already submitted. If you need help, contact us on WhatsApp with your order number.";

function readIdempotencyKey(input: unknown): string | null {
  if (!input || typeof input !== "object" || !("idempotencyKey" in input)) {
    return null;
  }
  const parsed = idempotencyKeySchema.safeParse(
    (input as Record<string, unknown>).idempotencyKey,
  );
  return parsed.success ? parsed.data : null;
}

export async function processCheckout(
  input: unknown,
): Promise<CheckoutActionResult> {
  try {
    const limit = await consumeRateLimit("checkout");
    if (!limit.allowed) {
      return {
        success: false,
        message: "Please wait a moment before trying again.",
        retryAfterSeconds: limit.retryAfterSeconds,
      };
    }
    const idempotencyKey = readIdempotencyKey(input);
    if (idempotencyKey) {
      const existing = await findOrderByIdempotencyKey(idempotencyKey);
      if (existing) {
        return {
          success: false,
          message: duplicateMessage,
          orderNumber: existing.orderNumber,
        };
      }
    }

    const parsed = checkoutSchema.safeParse(input);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (typeof field === "string" && !fieldErrors[field]) {
          fieldErrors[field] = issue.message;
        }
      }
      return {
        success: false,
        message: "Check the highlighted fields and try again.",
        fieldErrors,
      };
    }

    const cartId = await getCurrentCartIdForCheckout();
    // Read from the server-side session, never from the form. A failed
    // lookup falls back to a guest order rather than blocking checkout.
    const customer = await getCurrentCustomer().catch(() => null);
    const result = await createOrderFromCart(
      parsed.data,
      cartId,
      customer?.id ?? null,
    );

    if (result.status === "duplicate") {
      return {
        success: false,
        message: duplicateMessage,
        orderNumber: result.orderNumber,
      };
    }
    if (result.status === "rejected") {
      const message = {
        empty: "Your cart is empty. Add an item before checking out.",
        review: "Your cart has changed. Review it before placing the order.",
        stock:
          "Stock changed while placing the order. Review your cart and try again.",
      }[result.reason];
      return { success: false, message };
    }

    await clearCartCookieAfterCheckout();
    await setOrderAccessCookie(result.orderNumber, result.accessToken);
    // Set before the refresh below so a re-rendered /checkout (now with an
    // empty cart) opens this order instead of the cart.
    await setLastOrderCookie(result.orderNumber);
    revalidatePath("/cart");
    revalidatePath("/");
    // Only reached for a freshly created order: duplicate submissions, rejected
    // carts and failed checkouts return above, so the owner is emailed once.
    try {
      notifyOwnerOfNewOrder(result.orderNumber);
    } catch {
      logger.warn("notification_failed");
    }
    return {
      success: true,
      orderNumber: result.orderNumber,
      accessToken: result.accessToken,
    };
  } catch {
    logger.error("checkout_failed");
    return {
      success: false,
      message: "We could not place your order. Please try again.",
    };
  }
}
