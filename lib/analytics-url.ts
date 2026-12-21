/**
 * Cleans a page URL before Vercel Web Analytics or Speed Insights sends it.
 *
 * Query strings are dropped: order links carry a private access token, and
 * search, sign-up and account notices can carry what a shopper typed. Order
 * numbers in the path are replaced with a placeholder so one order cannot be
 * picked out in the dashboard. Returns null (send nothing) for admin pages,
 * which a script left over from a "View store" visit could otherwise report,
 * and for a URL that cannot be parsed.
 */
const ORDER_PATHS: RegExp[] = [/^\/order\/[^/]+/, /^\/account\/orders\/[^/]+/];

export function redactAnalyticsUrl(rawUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }

  if (url.pathname === "/admin" || url.pathname.startsWith("/admin/")) {
    return null;
  }

  url.search = "";
  url.hash = "";

  for (const pattern of ORDER_PATHS) {
    if (pattern.test(url.pathname)) {
      url.pathname = url.pathname.replace(pattern, (match) =>
        match.replace(/[^/]+$/, "[orderNumber]"),
      );
      break;
    }
  }

  return url.toString();
}
