import "server-only";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { logger } from "@/lib/logger";
import { v2 as cloudinary } from "cloudinary";
import { env } from "@/lib/env";
import { photoAccess, type PhotoAccess } from "@/lib/photo-access";
import {
  MIME_TO_FORMAT,
  MAX_FILE_BYTES,
  detectImageMime,
  UPLOAD_FOLDER,
  type AllowedMimeType,
} from "@/lib/image-upload";

/**
 * Single storage seam for the admin image pipeline. Everything that talks to a
 * binary store lives here so the provider can be swapped later without
 * touching actions or components. This module is server-only: it reads
 * CLOUDINARY_API_SECRET and must never be imported into a client bundle.
 */

const verifiedAsset = Symbol("verified-image-asset");
export type VerifiedImageAsset = {
  publicId: string;
  url: string;
  bytes: number;
  format: string;
  readonly [verifiedAsset]: true;
};

const assetResponseSchema = z.object({
  public_id: z.string().min(1).max(256),
  secure_url: z.string().url().max(2048),
  resource_type: z.literal("image"),
  format: z.enum(["jpg", "png", "webp"]),
  bytes: z.number().int().positive().max(MAX_FILE_BYTES),
});

export type DestroyResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * Where an upload goes. Product images keep their bytes exactly. Customer
 * photos are re-encoded with Cloudinary's force_strip flag, which removes
 * EXIF, GPS and other metadata on Cloudinary's side, so the stored size can
 * differ from the uploaded size. They are also private to the admin.
 */
export type UploadOptions = {
  folder: string;
  stripMetadata: boolean;
  /** "authenticated" photos open only through a link signed by this server. */
  access?: PhotoAccess;
};

const productUpload: UploadOptions = { folder: UPLOAD_FOLDER, stripMetadata: false };

export interface StorageProvider {
  uploadImage(bytes: Uint8Array, mimeType: AllowedMimeType, options?: UploadOptions): Promise<VerifiedImageAsset>;
  destroyImage(publicId: string, access?: PhotoAccess): Promise<DestroyResult>;
  /** Reads a stored photo as a JPEG for the server to pass on, or null. */
  readImage(
    image: { publicId: string; url: string },
    maxWidth: number,
  ): Promise<ReadableStream<Uint8Array> | null>;
}

let configured = false;
function ensureConfigured(): void {
  if (configured) return;
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  configured = true;
}

export const cloudinaryProvider: StorageProvider = {
  async uploadImage(bytes, mimeType, options = productUpload) {
    if (!bytes.length || bytes.length > MAX_FILE_BYTES || detectImageMime(bytes) !== mimeType) {
      throw new Error("Invalid image.");
    }
    ensureConfigured();
    const id = randomUUID();
    const { folder, stripMetadata, access = "upload" } = options;
    const publicId = `${folder}/${id}`;
    const uploaded: unknown = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream({
        folder, public_id: id, resource_type: "image", type: access,
        allowed_formats: ["jpg", "png", "webp"], overwrite: false,
        use_filename: false, unique_filename: false, timeout: 30_000,
        // An incoming transformation: cap the size and strip all metadata.
        ...(stripMetadata ? { transformation: [{ crop: "limit", width: 2560, height: 2560, flags: "force_strip" }] } : {}),
      }, (error, result) => error ? reject(new Error("Image upload failed.")) : resolve(result));
      stream.on("error", () => reject(new Error("Image upload failed.")));
      stream.end(Buffer.from(bytes));
    });
    const parsed = assetResponseSchema.safeParse(uploaded);
    if (parsed.success) {
      const asset = parsed.data;
      const url = new URL(asset.secure_url);
      const path = `/${env.CLOUDINARY_CLOUD_NAME}/image/${access}/`;
      // A private photo comes back with a working signed link. Drop the
      // signature, so the address saved in the database opens nothing.
      if (access === "authenticated") {
        url.pathname = url.pathname.replace(/\/s--[\w-]+--\//, "/");
      }
      const deliveryPath = decodeURIComponent(url.pathname.slice(path.length)).replace(/^v\d+\//, "");
      if (asset.public_id === publicId && (stripMetadata || asset.bytes === bytes.length) && asset.format === MIME_TO_FORMAT[mimeType] &&
        url.protocol === "https:" && url.hostname === "res.cloudinary.com" && !url.port && !url.username && !url.password &&
        !url.search && !url.hash && url.pathname.startsWith(path) && deliveryPath === `${publicId}.${asset.format}`) {
        return { publicId, url: url.toString(), bytes: asset.bytes, format: asset.format, [verifiedAsset]: true };
      }
    }
    // Only the server-generated ID is eligible for cleanup; never trust a returned ID.
    const cleaned = await cloudinaryProvider.destroyImage(publicId, access);
    if (!cleaned.ok) logger.warn("upload_cleanup_failed");
    throw new Error("Image upload could not be verified.");
  },

  async destroyImage(publicId, access = "upload") {
    try {
      ensureConfigured();
      const result = await cloudinary.uploader.destroy(publicId, {
        type: access,
        // Clears copies kept by the delivery network too.
        invalidate: true,
      });
      // Cloudinary returns { result: "ok" | "not found" }.
      if (result?.result === "ok" || result?.result === "not found") {
        return { ok: true };
      }
      return {
        ok: false,
        error: "Cloudinary could not confirm deletion. The image was kept.",
      };
    } catch {
      // Never leak provider/secret details to the client.
      return {
        ok: false,
        error: "Cloudinary could not confirm deletion. The image was kept.",
      };
    }
  },

  async readImage({ publicId, url }, maxWidth) {
    ensureConfigured();
    const signedUrl = cloudinary.url(publicId, {
      resource_type: "image",
      type: photoAccess(url),
      sign_url: true,
      secure: true,
      format: "jpg",
      transformation: [{ width: maxWidth, crop: "limit", quality: "auto" }],
    });
    const response = await fetch(signedUrl, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    return response.ok ? response.body : null;
  },
};

/** The active storage provider. Swap this binding to change providers. */
export const storage: StorageProvider = cloudinaryProvider;
