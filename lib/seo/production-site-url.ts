/**
 * Build-time guard for the public site address, used by next.config.ts.
 *
 * NEXT_PUBLIC_SITE_URL feeds canonical links, the sitemap, Open Graph tags and
 * the admin links in owner emails. Without it the app falls back to
 * http://localhost:3000, which is fine locally but would publish broken links
 * from a live deploy. So a Vercel production build stops unless the value is a
 * public https:// address. Preview and local builds are not affected.
 */

const PRIVATE_HOST =
  /^(localhost|.*\.localhost|.*\.local|.*\.internal|0\.0\.0\.0|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|\[::1\])$/i;

export function productionSiteUrlProblem(
  value: string | undefined,
): string | null {
  const raw = value?.trim();
  if (!raw) return "NEXT_PUBLIC_SITE_URL is not set.";
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return "NEXT_PUBLIC_SITE_URL is not a valid URL.";
  }
  if (url.protocol !== "https:") {
    return "NEXT_PUBLIC_SITE_URL must start with https://.";
  }
  if (PRIVATE_HOST.test(url.hostname) || !url.hostname.includes(".")) {
    return "NEXT_PUBLIC_SITE_URL must be the shop's public address.";
  }
  return null;
}

export function assertProductionSiteUrl(
  environment: Record<string, string | undefined>,
): void {
  if (environment.VERCEL_ENV !== "production") return;
  const problem = productionSiteUrlProblem(environment.NEXT_PUBLIC_SITE_URL);
  if (problem) {
    throw new Error(
      `${problem} Set it in Vercel to the live address, for example https://www.example.com, then redeploy.`,
    );
  }
}
