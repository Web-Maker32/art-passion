import {
  MAX_UPLOADED_IMAGE_BYTES,
  needsShrinking,
  type CustomRequestImageUploadResult,
} from "@/lib/custom-request-images";

/**
 * Browser-only helpers for the custom order photos: shrink anything over the
 * upload limit, then send one photo per request to the upload route.
 */

const MAX_EDGE_PX = 2560;
const QUALITIES = [0.85, 0.75, 0.65] as const;

function canvasToBlob(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob(resolve, "image/jpeg", quality);
  });
}

/**
 * Re-encodes a photo as JPEG until it fits the upload limit, scaling it down
 * when lowering the quality is not enough. Re-encoding also drops the photo's
 * metadata (for example GPS) before it leaves the phone.
 */
export async function shrinkPhoto(
  file: File,
  maxBytes: number = MAX_UPLOADED_IMAGE_BYTES,
): Promise<File> {
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  try {
    let scale = Math.min(1, MAX_EDGE_PX / Math.max(bitmap.width, bitmap.height));
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context) break;
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of QUALITIES) {
        const blob = await canvasToBlob(canvas, quality);
        if (blob && blob.size > 0 && blob.size <= maxBytes) {
          return new File([blob], "photo.jpg", { type: "image/jpeg" });
        }
      }
      scale *= 0.75;
    }
  } finally {
    bitmap.close();
  }
  throw new Error("The photo could not be made small enough.");
}

/** The file to upload: the original, or a shrunk copy when it is too big. */
export async function preparePhoto(file: File): Promise<File> {
  return needsShrinking(file.size) ? shrinkPhoto(file) : file;
}

export async function uploadCustomRequestPhoto({
  token,
  position,
  file,
}: {
  token: string;
  position: number;
  file: File;
}): Promise<CustomRequestImageUploadResult> {
  const body = new FormData();
  body.set("token", token);
  body.set("position", String(position));
  body.set("file", file);
  try {
    const response = await fetch("/api/custom-requests/images", {
      method: "POST",
      body,
      credentials: "same-origin",
      headers: { "x-custom-request-upload": "1" },
    });
    const result = (await response.json()) as CustomRequestImageUploadResult;
    if (response.ok && result.success) return result;
    return result.success
      ? { success: false, code: "unknown", message: "The photo could not be uploaded." }
      : result;
  } catch {
    return {
      success: false,
      code: "network",
      message: "The photo could not be uploaded. Check your connection.",
    };
  }
}
