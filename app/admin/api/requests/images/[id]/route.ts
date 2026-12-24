import { assertAdmin } from "@/lib/admin-auth";
import { getCustomRequestImage } from "@/lib/custom-requests";
import { logger } from "@/lib/logger";
import { storage } from "@/lib/storage";

/**
 * Shows one customer photo to the signed-in admin. The photo is fetched by the
 * server and passed on, so its storage address never reaches a browser and no
 * copy is kept in a shared cache.
 */

const THUMBNAIL_WIDTH = 480;
const LARGE_WIDTH = 1600;

function refuse(status: number, message: string) {
  return new Response(message, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await assertAdmin();
    if (!auth.authorized) return refuse(401, "Please sign in again.");

    const { id } = await context.params;
    const image = await getCustomRequestImage(id);
    if (!image) return refuse(404, "Photo not found.");

    const large = new URL(request.url).searchParams.get("size") === "large";
    const body = await storage.readImage(
      image,
      large ? LARGE_WIDTH : THUMBNAIL_WIDTH,
    );
    if (!body) return refuse(502, "The photo could not be opened.");
    return new Response(body, {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Disposition": "inline",
        "Content-Type": "image/jpeg",
        "Cross-Origin-Resource-Policy": "same-origin",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    logger.warn("custom_request_image_read_failed");
    return refuse(502, "The photo could not be opened.");
  }
}
