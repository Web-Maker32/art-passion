import { describe, expect, it } from "vitest";
import {
  DEFAULT_SHARE_IMAGE,
  isRealProductPhoto,
  pickShareImage,
  shareSizedCloudinaryUrl,
  shareMetadata,
} from "@/lib/seo/share-metadata";

describe("isRealProductPhoto", () => {
  it.each([undefined, null, "", "  ", "/placeholder.svg", "https://placehold.co/600x600"])(
    "treats %s as no photo",
    (url) => expect(isRealProductPhoto(url)).toBe(false),
  );

  it("accepts an uploaded photo", () => {
    expect(isRealProductPhoto("https://res.cloudinary.com/demo/image/upload/a.jpg")).toBe(true);
  });
});

describe("pickShareImage", () => {
  it("uses the first real photo and its alt text", () => {
    expect(
      pickShareImage(
        [
          { url: "https://placehold.co/600x600", alt: "demo" },
          { url: "https://example.test/rose.jpg", alt: "Felt rose" },
        ],
        "Felt Rose Kit",
      ),
    ).toEqual({ url: "https://example.test/rose.jpg", alt: "Felt rose" });
  });

  it("falls back to the product name for a blank alt", () => {
    expect(pickShareImage([{ url: "https://example.test/a.jpg", alt: " " }], "Kit")).toEqual({
      url: "https://example.test/a.jpg",
      alt: "Kit",
    });
  });

  it("falls back to the store image without a real photo", () => {
    expect(pickShareImage([], "Kit")).toEqual(DEFAULT_SHARE_IMAGE);
  });

  it("asks Cloudinary for a small 1200x630 JPEG instead of the original upload", () => {
    expect(
      pickShareImage([{ url: "https://res.cloudinary.com/demo/image/upload/v17/products/rose.png", alt: "Rose" }], "Kit"),
    ).toEqual({
      url: "https://res.cloudinary.com/demo/image/upload/c_fill,g_auto,w_1200,h_630,f_jpg,q_auto/v17/products/rose.png",
      alt: "Rose",
      width: 1200,
      height: 630,
    });
  });
});

describe("shareSizedCloudinaryUrl", () => {
  it("leaves other hosts and already-transformed URLs alone", () => {
    expect(shareSizedCloudinaryUrl("https://example.test/a.jpg")).toBeNull();
    expect(
      shareSizedCloudinaryUrl("https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_640/v1/a.jpg"),
    ).toBeNull();
  });
});

describe("shareMetadata", () => {
  it("keeps site name, locale and a large twitter card", () => {
    const metadata = shareMetadata({ title: "T", description: "D", path: "/x" });
    expect(metadata.openGraph).toMatchObject({
      url: "/x",
      siteName: "Art Passion",
      locale: "en_PK",
      images: [DEFAULT_SHARE_IMAGE],
    });
    expect(metadata.twitter).toMatchObject({
      card: "summary_large_image",
      title: "T",
      images: { url: "/og-image.png" },
    });
  });

  it("sets no og:url without a path (root layout)", () => {
    const metadata = shareMetadata({ title: "T", description: "D" });
    expect(metadata.openGraph).not.toHaveProperty("url");
  });
});
