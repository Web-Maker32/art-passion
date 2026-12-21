"use server";

import { redirect } from "next/navigation";
import {
  bumpCustomerSessionVersion,
  createCustomer,
  customerLoginFailureDelayMs,
  delay,
  safeNextPath,
  verifyCustomerCredentials,
} from "@/lib/customer-auth";
import {
  fieldErrorsFrom,
  logInSchema,
  signUpSchema,
} from "@/lib/customer-schema";
import {
  destroyCustomerSessionCookie,
  readCustomerSession,
  setCustomerSessionCookie,
} from "@/lib/customer-session";
import { logger } from "@/lib/logger";
import { consumeRateLimit, resetRateLimit } from "@/lib/rate-limit";

export type CustomerAuthResult =
  | { success: true }
  | {
      success: false;
      message: string;
      fieldErrors?: Record<string, string>;
      retryAfterSeconds?: number;
    };

const fieldsMessage = "Check the highlighted fields and try again.";
const tryAgainMessage = "Something went wrong. Please try again.";
// One message for every failed login, so it never reveals whether an email
// has an account.
const logInFailedMessage = "That email and password do not match.";

function readEmail(input: unknown): string | undefined {
  if (!input || typeof input !== "object") return undefined;
  const value = (input as Record<string, unknown>).email;
  return typeof value === "string" ? value : undefined;
}

function tooMany(retryAfterSeconds: number): CustomerAuthResult {
  return {
    success: false,
    message: "Too many attempts. Please wait a few minutes and try again.",
    retryAfterSeconds,
  };
}

export async function signUp(
  input: unknown,
  next?: unknown,
): Promise<CustomerAuthResult> {
  let session: { customerId: string; sessionVersion: number } | null = null;
  try {
    const limit = await consumeRateLimit("customerSignup");
    if (!limit.allowed) return tooMany(limit.retryAfterSeconds);

    const parsed = signUpSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        message: fieldsMessage,
        fieldErrors: fieldErrorsFrom(parsed.error),
      };
    }

    const result = await createCustomer(parsed.data);
    if (result.status === "exists") {
      return {
        success: false,
        message: fieldsMessage,
        fieldErrors: {
          email:
            "An account with this email already exists. Log in, or message us on WhatsApp if you forgot your password.",
        },
      };
    }
    session = result;
  } catch {
    logger.error("customer_auth_failed");
    return { success: false, message: tryAgainMessage };
  }

  await setCustomerSessionCookie(session.customerId, session.sessionVersion);
  redirect(safeNextPath(next));
}

export async function logIn(
  input: unknown,
  next?: unknown,
): Promise<CustomerAuthResult> {
  let session: { customerId: string; sessionVersion: number } | null = null;
  try {
    const parsed = logInSchema.safeParse(input);
    // Count the attempt before any bcrypt work, per IP and per email.
    const limit = await consumeRateLimit("customerLogin", {
      email: parsed.success ? parsed.data.email : readEmail(input),
    });
    if (!limit.allowed) return tooMany(limit.retryAfterSeconds);

    if (!parsed.success) {
      return {
        success: false,
        message: fieldsMessage,
        fieldErrors: fieldErrorsFrom(parsed.error),
      };
    }

    session = await verifyCustomerCredentials(parsed.data);
    if (!session) {
      await delay(customerLoginFailureDelayMs);
      return { success: false, message: logInFailedMessage };
    }
    await resetRateLimit("customerLogin", { email: parsed.data.email });
  } catch {
    logger.error("customer_auth_failed");
    return { success: false, message: tryAgainMessage };
  }

  await setCustomerSessionCookie(session.customerId, session.sessionVersion);
  redirect(safeNextPath(next));
}

/**
 * Always logs out. The signed cookie names the customer, so no account lookup
 * is needed. The session version is bumped so every copy of the cookie stops
 * working, and the cookie is cleared and the visitor sent home even if the
 * database step fails.
 */
export async function logOut(): Promise<void> {
  try {
    const session = await readCustomerSession();
    if (session) await bumpCustomerSessionVersion(session.customerId);
  } catch {
    logger.error("customer_auth_failed");
  }
  await destroyCustomerSessionCookie();
  redirect("/");
}
