import dotenv from "dotenv";
import { PrismaNeon } from "@prisma/adapter-neon";
import { v2 as cloudinary } from "cloudinary";
import { PrismaClient } from "../generated/prisma/client";
import { CUSTOM_REQUEST_IMAGE_FOLDER } from "../lib/custom-request-images";
import type { PhotoAccess } from "../lib/photo-access";
import { planUploadReconcile, type StoredAsset } from "../lib/upload-reconcile";

dotenv.config({ path: [".env.local", ".env"] });

const apply = process.argv.includes("--apply");

/**
 * Finds custom request photos in Cloudinary that no request points at (for
 * example, an upload whose save failed and whose cleanup also failed).
 *
 * Safe by design:
 * - a dry run by default: it only prints what it would delete;
 * - only the art-passion/custom-requests folder is read, never products;
 * - only photos older than 24 hours with no database row are candidates.
 *
 * Usage:
 *   pnpm uploads:reconcile           list orphaned photos, change nothing
 *   pnpm uploads:reconcile --apply   delete them from Cloudinary
 */
async function listAssets(access: PhotoAccess): Promise<StoredAsset[]> {
  const assets: StoredAsset[] = [];
  let cursor: string | undefined;
  do {
    const page = await cloudinary.api.resources({
      type: access,
      resource_type: "image",
      prefix: `${CUSTOM_REQUEST_IMAGE_FOLDER}/`,
      max_results: 500,
      ...(cursor ? { next_cursor: cursor } : {}),
    });
    for (const resource of page.resources as Array<{
      public_id: string;
      created_at: string;
    }>) {
      assets.push({
        publicId: resource.public_id,
        createdAt: new Date(resource.created_at),
      });
    }
    cursor = page.next_cursor;
  } while (cursor);
  return assets;
}

async function main() {
  const connectionString = process.env.DATABASE_URL;
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!connectionString || !cloudName || !apiKey || !apiSecret) {
    throw new Error(
      "DATABASE_URL and the CLOUDINARY_* settings must be set before reconciling uploads.",
    );
  }
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
  const prisma = new PrismaClient({
    adapter: new PrismaNeon({ connectionString }),
  });

  try {
    // Newer photos are private, older ones may still be public.
    const accessTypes = ["upload", "authenticated"] as const;
    const assets: StoredAsset[] = [];
    const accessOf = new Map<string, PhotoAccess>();
    for (const access of accessTypes) {
      for (const asset of await listAssets(access)) {
        assets.push(asset);
        accessOf.set(asset.publicId, access);
      }
    }
    const known = new Set<string>();
    const ids = assets.map((asset) => asset.publicId);
    for (let i = 0; i < ids.length; i += 500) {
      const rows = await prisma.customRequestImage.findMany({
        where: { publicId: { in: ids.slice(i, i + 500) } },
        select: { publicId: true },
      });
      for (const row of rows) known.add(row.publicId);
    }

    const plan = planUploadReconcile({
      assets,
      knownPublicIds: known,
      folder: CUSTOM_REQUEST_IMAGE_FOLDER,
      now: new Date(),
    });
    console.log(
      `Checked ${assets.length} photo(s): ${plan.linked} linked to a request, ${plan.tooNew} newer than 24 hours, ${plan.orphans.length} orphaned.`,
    );
    for (const publicId of plan.orphans) console.log(`  orphan: ${publicId}`);

    if (!apply) {
      console.log("Dry run: nothing was deleted. Add --apply to delete them.");
      return;
    }
    let deleted = 0;
    for (const publicId of plan.orphans) {
      const result = await cloudinary.uploader.destroy(publicId, {
        type: accessOf.get(publicId),
        invalidate: true,
      });
      if (result?.result === "ok" || result?.result === "not found") {
        deleted += 1;
      } else {
        console.warn(`  could not delete: ${publicId}`);
      }
    }
    console.log(`Deleted ${deleted} of ${plan.orphans.length} orphaned photo(s).`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Reconcile failed.");
  process.exitCode = 1;
});
