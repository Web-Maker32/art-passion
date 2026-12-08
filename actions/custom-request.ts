"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { MAX_CUSTOM_REQUEST_IMAGES } from "@/lib/custom-request-images";
import { customRequestSchema } from "@/lib/custom-request-schema";
import { createCustomRequestUploadToken } from "@/lib/custom-request-upload-token";
import { createCustomRequest } from "@/lib/custom-requests";
import { notifyOwnerOfCustomRequest } from "@/lib/email/send-owner-custom-request";
import { logger } from "@/lib/logger";
import { consumeRateLimit } from "@/lib/rate-limit";

export type CustomRequestActionResult =
  | {
      success: true;
      reference: string;
      /** Lets the browser attach photos to this new request for 30 minutes. */
      uploadToken: string | null;
    }
  | {
      success: false;
      message: string;
      fieldErrors?: Record<string, string>;
      retryAfterSeconds?: number;
    };

/**
 * "Send request" on /custom-order. Saves the request first, then emails the
 * owner after the response. A repeat of the same submission, or the same
 * details from the same phone within 10 minutes, returns the first
 * reference and sends no second email.
 *
 * `photosChosen` is how many photos the browser will upload next. Only a new
 * request gets an upload token, so a repeat cannot attach photos to a request
 * someone else saved.
 */
const photosChosenSchema = z.number().int().min(0).max(MAX_CUSTOM_REQUEST_IMAGES);

export async function submitCustomRequest(
  input: unknown,
  photosChosen: unknown = 0,
): Promise<CustomRequestActionResult> {
  try {
    const limit = await consumeRateLimit("customRequest");
    if (!limit.allowed) {
      return {
        success: false,
        message: "Please wait a few minutes before sending another request.",
        retryAfterSeconds: limit.retryAfterSeconds,
      };
    }

    const parsed = customRequestSchema.safeParse(input);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (typeof field === "string" && !fieldErrors[field]) {
          fieldErrors[field] = issue.message;
        }
      }
      if (fieldErrors.honeypot) {
        return { success: false, message: "We could not send your request." };
      }
      return {
        success: false,
        message: "Check the highlighted fields and try again.",
        fieldErrors,
      };
    }

    // Only the request details are stored; the key and honeypot are not.
    const {
      idempotencyKey,
      customerName,
      customerPhone,
      customerEmail,
      itemIdea,
      quantity,
      coloursSize,
      neededBy,
      budget,
      notes,
      giftWrap,
      giftNote,
    } = parsed.data;
    const result = await createCustomRequest(
      {
        customerName,
        customerPhone,
        customerEmail,
        itemIdea,
        quantity,
        coloursSize,
        neededBy,
        budget,
        notes,
        giftWrap,
        giftNote,
      },
      idempotencyKey,
    );
    if (result.status === "created") {
      revalidatePath("/admin");
      revalidatePath("/admin/requests");
      const photos = photosChosenSchema.safeParse(photosChosen);
      notifyOwnerOfCustomRequest(result.id, photos.success ? photos.data : 0);
      return {
        success: true,
        reference: result.reference,
        uploadToken: createCustomRequestUploadToken(result.id),
      };
    }
    return { success: true, reference: result.reference, uploadToken: null };
  } catch {
    logger.error("custom_request_failed");
    return {
      success: false,
      message:
        "We could not send your request. Please try again or message us on WhatsApp.",
    };
  }
}
