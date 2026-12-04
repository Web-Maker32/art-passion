import { z } from "zod";
import { ALLOWED_MIME_TYPES, MAX_FILE_BYTES } from "@/lib/image-upload";

/**
 * Isomorphic limits for photos attached to a custom request. No secrets and
 * no "server-only" guard, so the form enforces the same limits the server
 * does. Token signing lives in lib/custom-request-upload-token.ts.
 */

export const CUSTOM_REQUEST_IMAGE_FOLDER = "art-passion/custom-requests";
export const MAX_CUSTOM_REQUEST_IMAGES = 3;

/** What the customer may pick. Anything over the upload limit is shrunk first. */
export const MAX_PICKED_IMAGE_BYTES = 5_000_000;

/** What the server accepts (Vercel caps a request body at about 4.5 MB). */
export const MAX_UPLOADED_IMAGE_BYTES = MAX_FILE_BYTES;

/** The upload token is valid for this long after the request is saved. */
export const CUSTOM_REQUEST_UPLOAD_TOKEN_TTL_MS = 30 * 60 * 1000;

export const CUSTOM_REQUEST_IMAGE_NOTE =
  "Don't upload photos of people or private documents.";

export const CUSTOM_REQUEST_WHATSAPP_PHOTO_NOTE =
  "Attach your photo in WhatsApp before sending.";

/** The form fields that travel with one uploaded image. */
export const customRequestImageFieldsSchema = z
  .object({
    token: z.string().min(1).max(512),
    position: z.coerce
      .number()
      .int()
      .min(0)
      .max(MAX_CUSTOM_REQUEST_IMAGES - 1),
  })
  .strict();

export type CustomRequestImageUploadResult =
  | { success: true; position: number }
  | { success: false; code: string; message: string };

/**
 * Checks a picked file before any preview or upload. Returns a plain-language
 * reason, or null when the file is acceptable.
 */
export function validatePickedImage(
  type: string,
  sizeBytes: number,
): string | null {
  if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(type)) {
    return "Choose a JPEG, PNG or WebP photo.";
  }
  if (sizeBytes <= 0) return "That file is empty.";
  if (sizeBytes > MAX_PICKED_IMAGE_BYTES) {
    return "Each photo must be 5 MB or smaller.";
  }
  return null;
}

/** True when the browser must shrink the photo before it is uploaded. */
export function needsShrinking(sizeBytes: number): boolean {
  return sizeBytes > MAX_UPLOADED_IMAGE_BYTES;
}
