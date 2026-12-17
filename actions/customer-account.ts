"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import {
  customerLoginFailureDelayMs,
  delay,
  getCurrentCustomer,
  hashCustomerPassword,
} from "@/lib/customer-auth";
import {
  customerDetailsSchema,
  deleteAccountSchema,
  fieldErrorsFrom,
  setPasswordSchema,
} from "@/lib/customer-schema";
import {
  destroyCustomerSessionCookie,
  setCustomerSessionCookie,
} from "@/lib/customer-session";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { consumeRateLimit } from "@/lib/rate-limit";

export type SaveDetailsResult =
  | { success: true }
  | {
      success: false;
      message: string;
      fieldErrors?: Record<string, string>;
      loggedOut?: boolean;
    };

/** Saves the logged-in customer's own details. Never takes an id from the client. */
export async function saveCustomerDetails(
  input: unknown,
): Promise<SaveDetailsResult> {
  try {
    const customer = await getCurrentCustomer();
    if (!customer) {
      return {
        success: false,
        message: "Your login has ended. Log in again to save your details.",
        loggedOut: true,
      };
    }

    const parsed = customerDetailsSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        message: "Check the highlighted fields and try again.",
        fieldErrors: fieldErrorsFrom(parsed.error),
      };
    }

    const data = parsed.data;
    await prisma.customer.update({
      where: { id: customer.id },
      data: {
        name: data.name,
        phone: data.phone || null,
        addressLine1: data.addressLine1 || null,
        city: data.city || null,
        province: data.province || null,
        postalCode: data.postalCode || null,
      },
    });
    revalidatePath("/account");
    return { success: true };
  } catch {
    logger.error("customer_account_failed");
    return {
      success: false,
      message: "Your details could not be saved. Please try again.",
    };
  }
}

export type SetPasswordResult =
  | { success: true; message: string }
  | {
      success: false;
      message: string;
      fieldErrors?: Record<string, string>;
      loggedOut?: boolean;
      retryAfterSeconds?: number;
    };

/**
 * Sets a password for a customer who signed up with Google, or changes an
 * existing one (the current password is then required). Other devices are
 * logged out; this one stays logged in.
 */
export async function setCustomerPassword(
  input: unknown,
): Promise<SetPasswordResult> {
  try {
    const customer = await getCurrentCustomer();
    if (!customer) {
      return {
        success: false,
        message: "Your login has ended. Log in again to change your password.",
        loggedOut: true,
      };
    }

    const parsed = setPasswordSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        message: "Check the highlighted fields and try again.",
        fieldErrors: fieldErrorsFrom(parsed.error),
      };
    }

    // Guessing the current password counts against the same login budget.
    const limit = await consumeRateLimit("customerLogin", { email: customer.email });
    if (!limit.allowed) {
      return {
        success: false,
        message: "Too many attempts. Please wait a few minutes and try again.",
        retryAfterSeconds: limit.retryAfterSeconds,
      };
    }

    const stored = await prisma.customer.findUnique({
      where: { id: customer.id },
      select: { passwordHash: true },
    });
    const hadPassword = Boolean(stored?.passwordHash);
    if (stored?.passwordHash) {
      const matches = await bcrypt.compare(
        parsed.data.currentPassword,
        stored.passwordHash,
      );
      if (!matches) {
        await delay(customerLoginFailureDelayMs);
        return {
          success: false,
          message: "Check the highlighted fields and try again.",
          fieldErrors: { currentPassword: "That is not your current password." },
        };
      }
    }

    const passwordHash = await hashCustomerPassword(parsed.data.newPassword);
    const updated = await prisma.customer.update({
      where: { id: customer.id },
      data: { passwordHash, sessionVersion: { increment: 1 } },
      select: { id: true, sessionVersion: true },
    });
    // Keep this device logged in with the new session version.
    await setCustomerSessionCookie(updated.id, updated.sessionVersion);
    revalidatePath("/account");
    return {
      success: true,
      message: hadPassword
        ? "Password changed. Any other devices have been logged out."
        : "Password set. You can now also log in with your email and this password.",
    };
  } catch {
    logger.error("customer_account_failed");
    return {
      success: false,
      message: "Your password could not be saved. Please try again.",
    };
  }
}

export type DeleteAccountResult = {
  success: false;
  message: string;
  fieldErrors?: Record<string, string>;
  loggedOut?: boolean;
  retryAfterSeconds?: number;
};

/**
 * Deletes the logged-in customer's own account: saved details, password,
 * Google link and reset links. Orders are kept (we must keep order records
 * for 6 months) but unlinked; each order keeps the name, phone and address
 * saved on it. Every login ends because the account no longer exists. On
 * success the visitor is logged out and sent to /account-deleted.
 */
export async function deleteCustomerAccount(
  input: unknown,
): Promise<DeleteAccountResult> {
  try {
    const customer = await getCurrentCustomer();
    if (!customer) {
      return {
        success: false,
        message: "Your login has ended. Log in again to delete your account.",
        loggedOut: true,
      };
    }

    const parsed = deleteAccountSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        message: "Confirm that you want to delete your account.",
        fieldErrors: fieldErrorsFrom(parsed.error),
      };
    }

    const stored = await prisma.customer.findUnique({
      where: { id: customer.id },
      select: { passwordHash: true },
    });
    if (stored?.passwordHash) {
      // Guessing the password counts against the same login budget.
      const limit = await consumeRateLimit("customerLogin", { email: customer.email });
      if (!limit.allowed) {
        return {
          success: false,
          message: "Too many attempts. Please wait a few minutes and try again.",
          retryAfterSeconds: limit.retryAfterSeconds,
        };
      }
      const matches =
        parsed.data.password.length > 0 &&
        (await bcrypt.compare(parsed.data.password, stored.passwordHash));
      if (!matches) {
        await delay(customerLoginFailureDelayMs);
        return {
          success: false,
          message: "Check your password and try again.",
          fieldErrors: {
            password: parsed.data.password
              ? "That is not your password."
              : "Enter your password.",
          },
        };
      }
    }

    // Unlink orders and remove reset links explicitly, rather than relying
    // only on the foreign keys, then delete the account itself.
    await prisma.$transaction([
      prisma.order.updateMany({
        where: { customerId: customer.id },
        data: { customerId: null },
      }),
      prisma.customerPasswordReset.deleteMany({
        where: { customerId: customer.id },
      }),
      prisma.customer.deleteMany({ where: { id: customer.id } }),
    ]);
    logger.info("customer_account_deleted");
  } catch {
    logger.error("customer_account_delete_failed");
    return {
      success: false,
      message: "Your account could not be deleted. Please try again.",
    };
  }

  // Outside the try: redirect() works by throwing.
  await destroyCustomerSessionCookie();
  redirect("/account-deleted");
}
