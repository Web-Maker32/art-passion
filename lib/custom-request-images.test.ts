import { describe, expect, it } from "vitest";
import {
  MAX_CUSTOM_REQUEST_IMAGES,
  needsShrinking,
  validatePickedImage,
} from "@/lib/custom-request-images";
import { planUploadReconcile } from "@/lib/upload-reconcile";

describe("picked photo limits", () => {
  it("accepts JPEG, PNG and WebP up to 5 MB", () => {
    expect(validatePickedImage("image/jpeg", 5_000_000)).toBeNull();
    expect(validatePickedImage("image/png", 1)).toBeNull();
    expect(validatePickedImage("image/webp", 1)).toBeNull();
  });

  it("explains what is wrong in plain words", () => {
    expect(validatePickedImage("image/gif", 10)).toBe(
      "Choose a JPEG, PNG or WebP photo.",
    );
    expect(validatePickedImage("image/jpeg", 0)).toBe("That file is empty.");
    expect(validatePickedImage("image/jpeg", 5_000_001)).toBe(
      "Each photo must be 5 MB or smaller.",
    );
  });

  it("shrinks only photos over the 4 MB the server accepts", () => {
    expect(needsShrinking(4_000_000)).toBe(false);
    expect(needsShrinking(4_000_001)).toBe(true);
  });

  it("allows 3 photos per request", () => {
    expect(MAX_CUSTOM_REQUEST_IMAGES).toBe(3);
  });
});

describe("planUploadReconcile", () => {
  const now = new Date("2026-12-03T12:00:00Z");
  const folder = "art-passion/custom-requests";
  const old = new Date("2026-12-01T12:00:00Z");

  it("lists only old, unlinked photos in the custom requests folder", () => {
    const plan = planUploadReconcile({
      assets: [
        { publicId: `${folder}/linked`, createdAt: old },
        { publicId: `${folder}/orphan`, createdAt: old },
        { publicId: `${folder}/fresh`, createdAt: new Date("2026-12-03T06:00:00Z") },
        { publicId: "art-passion/products/never", createdAt: old },
      ],
      knownPublicIds: new Set([`${folder}/linked`]),
      folder,
      now,
    });
    expect(plan).toEqual({ orphans: [`${folder}/orphan`], tooNew: 1, linked: 1 });
  });
});
