import dotenv from "dotenv";
import { PrismaNeon } from "@prisma/adapter-neon";
import { v2 as cloudinary } from "cloudinary";
import { PrismaClient } from "../generated/prisma/client";
import { toPrivatePhotoUrl } from "../lib/photo-access";

dotenv.config({ path: [".env.local", ".env"] });

const apply = process.argv.includes("--apply");

/**
 * Makes older custom request photos private. Photos sent before private
 * storage was added can be opened by anyone who has their address; new photos
 * cannot. Nothing is deleted, and a photo that is already private is skipped,
 * so it is safe to run again.
 *
 * Usage:
 *   pnpm uploads:lock-old           count the photos, change nothing
 *   pnpm uploads:lock-old --apply   make them private
 */
async function makePrivate(publicId: string): Promise<boolean> {
  try {
    await cloudinary.uploader.rename(publicId, publicId, {
      type: "upload",
      to_type: "authenticated",
      // Clears public copies kept by the delivery network.
      invalidate: true,
      overwrite: false,
    });
    return true;
  } catch {
    // An earlier run may have moved it but stopped before saving that.
    try {
      await cloudinary.api.resource(publicId, { type: "authenticated" });
      return true;
    } catch {
      return false;
    }
  }
}

async function main() {
  const connectionString = process.env.DATABASE_URL;
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!connectionString || !cloudName || !apiKey || !apiSecret) {
    throw new Error(
      "DATABASE_URL and the CLOUDINARY_* settings must be set before locking photos.",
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
    const photos = await prisma.customRequestImage.findMany({
      where: { url: { contains: "/image/upload/" } },
      select: { id: true, publicId: true, url: true },
    });
    console.log(
      `Database: ${new URL(connectionString).hostname.split(".")[0]}. ${photos.length} older photo(s) can still be opened without signing in.`,
    );
    if (!apply) {
      console.log("Dry run: nothing was changed. Add --apply to lock them.");
      return;
    }
    let locked = 0;
    for (const photo of photos) {
      if (!(await makePrivate(photo.publicId))) {
        console.warn(`  could not lock: ${photo.publicId}`);
        continue;
      }
      await prisma.customRequestImage.update({
        where: { id: photo.id },
        data: { url: toPrivatePhotoUrl(photo.url) },
        select: { id: true },
      });
      locked += 1;
    }
    console.log(`Locked ${locked} of ${photos.length} photo(s).`);
    if (locked < photos.length) process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Locking failed.");
  process.exitCode = 1;
});
