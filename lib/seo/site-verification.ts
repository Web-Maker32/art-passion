import type { Metadata } from "next";

/**
 * Google Search Console "HTML tag" verification.
 *
 * The owner pastes Google's code into the GOOGLE_SITE_VERIFICATION setting on
 * Vercel. Either the bare code or the whole <meta ... content="..."> tag that
 * Google shows is accepted. Anything that is not a plain code is ignored, so a
 * bad paste can never put odd text into the page head.
 */
const CODE_PATTERN = /^[A-Za-z0-9_-]{10,100}$/;

export function parseGoogleVerificationCode(raw: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;

  const fromTag = value.match(/content\s*=\s*["']([^"']*)["']/i)?.[1]?.trim();
  const code = fromTag ?? value;

  return CODE_PATTERN.test(code) ? code : null;
}

export function siteVerificationMetadata(
  raw: string | undefined = process.env.GOOGLE_SITE_VERIFICATION,
): Pick<Metadata, "verification"> {
  const google = parseGoogleVerificationCode(raw);
  return google ? { verification: { google } } : {};
}
