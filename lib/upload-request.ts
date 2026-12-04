import "server-only";
import { z } from "zod";
import { detectImageMime, IMAGE_SIZE_MESSAGE, MAX_FILE_BYTES, MAX_UPLOAD_BODY_BYTES, uploadProductSchema, validateImageFile } from "@/lib/image-upload";

export class UploadRequestError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

/**
 * Same-origin check for an upload. The marker header cannot be sent by a
 * plain cross-site form, and the Origin must be this site.
 */
export function checkUploadOrigin(
  request: Request,
  marker = "x-admin-upload",
  message = "Upload requests must come from this admin page.",
): void {
  const site = request.headers.get("sec-fetch-site");
  if (request.headers.get("origin") !== new URL(request.url).origin ||
    request.headers.get(marker) !== "1" ||
    (site !== null && site !== "same-origin" && site !== "none")) {
    throw new UploadRequestError(403, "csrf", message);
  }
}

export async function readImageUpload(request: Request) {
  const { fields, bytes, mimeType } = await readImageForm(request, ["productId"], "Send exactly one product and one image.");
  const product = uploadProductSchema.safeParse({ productId: fields.productId });
  if (!product.success) throw new UploadRequestError(400, "invalid_request", "Choose a valid product and image.");
  return { productId: product.data.productId, bytes, mimeType };
}

/**
 * Reads a multipart body with exactly one "file" and the named text fields,
 * never buffering more than MAX_UPLOAD_BODY_BYTES, then checks the file's
 * size and its real content (magic bytes) against the allowed image types.
 */
export async function readImageForm(request: Request, fieldNames: readonly string[], shapeMessage: string) {
  const length = request.headers.get("content-length");
  if (length !== null) {
    if (!/^\d{1,16}$/.test(length)) throw new UploadRequestError(400, "invalid_request", "Invalid upload length.");
    if (Number(length) > MAX_UPLOAD_BODY_BYTES) {
      await request.body?.cancel().catch(() => {});
      throw new UploadRequestError(413, "too_large", IMAGE_SIZE_MESSAGE);
    }
  }
  const contentType = z.string().max(512).regex(/^multipart\/form-data;\s*boundary=/i).safeParse(request.headers.get("content-type"));
  if (!contentType.success || !request.body) throw new UploadRequestError(400, "invalid_request", "Choose one image to upload.");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_UPLOAD_BODY_BYTES) {
        await reader.cancel().catch(() => {});
        throw new UploadRequestError(413, "too_large", IMAGE_SIZE_MESSAGE);
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  let form: FormData;
  try {
    const body = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
    form = await new Response(body, { headers: { "Content-Type": contentType.data } }).formData();
  } catch {
    throw new UploadRequestError(400, "invalid_request", "The upload could not be read.");
  }
  if (Array.from(form.keys()).length !== fieldNames.length + 1 || form.getAll("file").length !== 1 ||
    fieldNames.some((name) => form.getAll(name).length !== 1)) {
    throw new UploadRequestError(400, "invalid_request", shapeMessage);
  }
  const fields: Record<string, string> = {};
  for (const name of fieldNames) {
    const value = form.get(name);
    if (typeof value !== "string") throw new UploadRequestError(400, "invalid_request", shapeMessage);
    fields[name] = value;
  }
  const file = form.get("file");
  if (!file || typeof file === "string") throw new UploadRequestError(400, "invalid_request", shapeMessage);
  const oversize = file.size > MAX_FILE_BYTES;
  const reason = validateImageFile(file.type, file.size);
  if (reason) {
    throw new UploadRequestError(oversize ? 413 : file.size === 0 ? 400 : 415,
      oversize ? "too_large" : "invalid_image", reason);
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength > MAX_FILE_BYTES) throw new UploadRequestError(413, "too_large", IMAGE_SIZE_MESSAGE);
  const mimeType = detectImageMime(bytes);
  if (!mimeType || mimeType !== file.type) throw new UploadRequestError(415, "wrong_type", "Only genuine JPEG, PNG and WebP images with matching file types are allowed.");
  return { fields, bytes, mimeType };
}
