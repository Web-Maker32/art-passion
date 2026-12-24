import {
  CUSTOM_REQUEST_IMAGE_FOLDER,
  customRequestImageFieldsSchema,
  type CustomRequestImageUploadResult,
} from "@/lib/custom-request-images";
import { verifyCustomRequestUploadToken } from "@/lib/custom-request-upload-token";
import {
  canAttachCustomRequestImage,
  commitCustomRequestImage,
  isCustomRequestImageSaved,
} from "@/lib/custom-requests";
import { logger } from "@/lib/logger";
import { consumeRateLimit } from "@/lib/rate-limit";
import { storage, type VerifiedImageAsset } from "@/lib/storage";
import {
  checkUploadOrigin,
  readImageForm,
  UploadRequestError,
} from "@/lib/upload-request";

/**
 * Attaches one photo to a custom request the browser has just saved. The
 * signed upload token names that one request and expires after 30 minutes;
 * positions 0-2 and a unique index keep it to 3 photos. Photos go to
 * Cloudinary as private files with their metadata stripped; only the admin
 * photo route can open them. Nothing about the file or the
 * customer is logged.
 */

function respond(body: CustomRequestImageUploadResult, status: number) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function failure(status: number, code: string, message: string) {
  return respond({ success: false, code, message }, status);
}

async function cleanup(asset: VerifiedImageAsset) {
  try {
    if (!(await storage.destroyImage(asset.publicId, "authenticated")).ok) {
      logger.warn("upload_cleanup_failed");
    }
  } catch {
    logger.warn("upload_cleanup_failed");
  }
}

const expiredMessage =
  "This upload link has expired. Send the photo to us on WhatsApp instead.";

export async function POST(request: Request) {
  try {
    checkUploadOrigin(
      request,
      "x-custom-request-upload",
      "Photos can only be sent from the custom order page.",
    );
    const limit = await consumeRateLimit("customRequestImage", {
      requestHeaders: request.headers,
    });
    if (!limit.allowed) {
      return Response.json(
        {
          success: false,
          code: "rate_limited",
          message: "Too many photos sent. Please wait a few minutes.",
        } satisfies CustomRequestImageUploadResult,
        {
          status: 429,
          headers: {
            "Cache-Control": "no-store",
            "Retry-After": String(limit.retryAfterSeconds),
          },
        },
      );
    }

    const input = await readImageForm(
      request,
      ["token", "position"],
      "Send one photo at a time.",
    );
    const fields = customRequestImageFieldsSchema.safeParse(input.fields);
    if (!fields.success) {
      return failure(400, "invalid_request", "Send one photo at a time.");
    }
    const requestId = verifyCustomRequestUploadToken(fields.data.token);
    if (!requestId) return failure(403, "expired", expiredMessage);
    const { position } = fields.data;

    const allowed = await canAttachCustomRequestImage(requestId, position);
    if (allowed.status === "not_found") {
      return failure(404, "not_found", expiredMessage);
    }
    if (allowed.status !== "ok") {
      return failure(409, "full", "You can send up to 3 photos.");
    }

    let asset: VerifiedImageAsset;
    try {
      asset = await storage.uploadImage(input.bytes, input.mimeType, {
        folder: CUSTOM_REQUEST_IMAGE_FOLDER,
        stripMetadata: true,
        access: "authenticated",
      });
    } catch {
      logger.warn("upload_failed");
      return failure(502, "upload_failed", "The photo could not be uploaded.");
    }

    let saved;
    try {
      saved = await commitCustomRequestImage({ requestId, position, asset });
    } catch {
      // Delete the photo unless the save went through after all.
      try {
        if (!(await isCustomRequestImageSaved(asset.publicId))) {
          await cleanup(asset);
        }
      } catch {
        logger.warn("upload_cleanup_failed");
      }
      return failure(503, "save_failed", "The photo could not be saved.");
    }
    if (saved.status !== "ok") {
      await cleanup(asset);
      return saved.status === "not_found"
        ? failure(404, "not_found", expiredMessage)
        : failure(409, "full", "You can send up to 3 photos.");
    }
    return respond({ success: true, position }, 201);
  } catch (error) {
    if (error instanceof UploadRequestError) {
      return failure(error.status, error.code, error.message);
    }
    logger.warn("upload_failed");
    return failure(
      503,
      "unavailable",
      "Photo uploads are not working right now. Send the photo on WhatsApp instead.",
    );
  }
}
