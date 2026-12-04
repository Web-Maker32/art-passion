/**
 * Pure planning for `pnpm uploads:reconcile`. A Cloudinary photo under the
 * custom requests folder is an orphan when no CustomRequestImage row points
 * at it and it is older than the grace period, so an upload that is still
 * being saved is never touched.
 */

export const RECONCILE_GRACE_MS = 24 * 60 * 60 * 1000;

export type StoredAsset = { publicId: string; createdAt: Date };

export function planUploadReconcile({
  assets,
  knownPublicIds,
  folder,
  now,
  graceMs = RECONCILE_GRACE_MS,
}: {
  assets: readonly StoredAsset[];
  knownPublicIds: ReadonlySet<string>;
  folder: string;
  now: Date;
  graceMs?: number;
}): { orphans: string[]; tooNew: number; linked: number } {
  const prefix = `${folder}/`;
  const orphans: string[] = [];
  let tooNew = 0;
  let linked = 0;
  for (const asset of assets) {
    // Only ever this folder: product images are never candidates.
    if (!asset.publicId.startsWith(prefix)) continue;
    if (knownPublicIds.has(asset.publicId)) {
      linked += 1;
    } else if (now.getTime() - asset.createdAt.getTime() < graceMs) {
      tooNew += 1;
    } else {
      orphans.push(asset.publicId);
    }
  }
  return { orphans, tooNew, linked };
}
