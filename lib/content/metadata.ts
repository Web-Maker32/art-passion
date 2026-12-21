import type { Metadata } from "next";
import { shareMetadata } from "@/lib/seo/share-metadata";
import { siteConfig } from "@/lib/site-config";

/**
 * Shared metadata for informational pages. `path` is required so every page
 * publishes its own canonical URL and cannot inherit the home page one.
 */
export function contentMetadata({
  title,
  description,
  path,
}: {
  title: string;
  description: string;
  path: string;
}): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    // Page-level openGraph replaces the layout's, so each page must carry its
    // own share image, locale and twitter card instead of inheriting the home one.
    ...shareMetadata({
      title: `${title} | ${siteConfig.storeName}`,
      description,
      path,
    }),
  };
}
