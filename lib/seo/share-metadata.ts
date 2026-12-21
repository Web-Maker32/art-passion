import type { Metadata } from "next";
import { siteConfig } from "@/lib/site-config";

/**
 * Sharing (Open Graph + Twitter) metadata helpers.
 *
 * Next merges metadata shallowly: a page that sets `openGraph` replaces the
 * root layout's whole `openGraph` object (and the same for `twitter`), so
 * every page that sets one must restate the site name, locale and an image.
 */

export const DEFAULT_SHARE_IMAGE = {
  url: "/og-image.png",
  width: 1200,
  height: 630,
  alt: "Art Passion - the passion of art",
} as const;

export const SHARE_LOCALE = "en_PK";

/** Site-wide default title and description (root layout and home page). */
export const SITE_DEFAULT_TITLE = `${siteConfig.storeName} | Handmade felt play sets and art kits in Pakistan`;
export const SITE_DEFAULT_DESCRIPTION =
  "Art Passion makes handmade felt play sets, coloring kits, painting kits and gift sets in Pakistan, packed by hand and posted with care across the country.";

/**
 * True for a real product photo. Missing URLs, the local placeholder and
 * placehold.co demo images count as "no photo", as in product-card.tsx.
 */
export function isRealProductPhoto(url: string | null | undefined): url is string {
  if (!url || !url.trim()) return false;
  if (url === "/placeholder.svg") return false;
  return !url.startsWith("https://placehold.co/");
}

type ShareImage = { url: string; alt: string; width?: number; height?: number };

/** The first real photo, or the store image when there is none. */
export function pickShareImage(
  photos: ReadonlyArray<{ url: string; alt?: string | null }>,
  fallbackAlt: string,
): ShareImage {
  const photo = photos.find((candidate) => isRealProductPhoto(candidate.url));
  if (!photo) return { ...DEFAULT_SHARE_IMAGE };
  const alt = photo.alt?.trim() || fallbackAlt;
  const sized = shareSizedCloudinaryUrl(photo.url);
  return sized
    ? { url: sized, alt, width: SHARE_WIDTH, height: SHARE_HEIGHT }
    : { url: photo.url, alt };
}

const SHARE_WIDTH = 1200;
const SHARE_HEIGHT = 630;

/**
 * Original uploads can be several MB, and WhatsApp skips large preview
 * images. Ask Cloudinary for a 1200x630 JPEG crop instead. Returns null for
 * non-Cloudinary URLs or ones that already carry a transform.
 */
export function shareSizedCloudinaryUrl(url: string): string | null {
  if (!url.includes("res.cloudinary.com") || !url.includes("/upload/")) return null;
  const afterUpload = url.split("/upload/")[1] ?? "";
  const firstSegment = afterUpload.split("/")[0] ?? "";
  // A transform segment looks like "f_auto,q_auto,w_640"; version is "v123".
  if (/^[a-z]{1,3}_[^/]*$/.test(firstSegment)) return null;
  return url.replace(
    "/upload/",
    `/upload/c_fill,g_auto,w_${SHARE_WIDTH},h_${SHARE_HEIGHT},f_jpg,q_auto/`,
  );
}

/**
 * Full openGraph + twitter blocks for one page, keeping the layout's site
 * name, locale and large-image card that a shallow merge would drop. Leave
 * `path` out only in the root layout, so no page inherits another's og:url.
 */
export function shareMetadata({
  title,
  description,
  path,
  image = DEFAULT_SHARE_IMAGE,
}: {
  title: string;
  description: string;
  path?: string;
  image?: ShareImage;
}): Pick<Metadata, "openGraph" | "twitter"> {
  return {
    openGraph: {
      title,
      description,
      ...(path ? { url: path } : {}),
      siteName: siteConfig.storeName,
      locale: SHARE_LOCALE,
      type: "website",
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: { url: image.url, alt: image.alt },
    },
  };
}
