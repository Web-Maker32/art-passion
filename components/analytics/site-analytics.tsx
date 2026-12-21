"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { redactAnalyticsUrl } from "@/lib/analytics-url";

// Vercel Web Analytics (page views) and Speed Insights (real page speed).
// Neither sets cookies. Every URL is cleaned first: no query strings, no
// order numbers. Mounted in the shop layout only, so /admin is never counted.
export function SiteAnalytics() {
  return (
    <>
      <Analytics
        beforeSend={(event) => {
          const url = redactAnalyticsUrl(event.url);
          return url ? { ...event, url } : null;
        }}
      />
      <SpeedInsights
        beforeSend={(event) => {
          const url = redactAnalyticsUrl(event.url);
          return url ? { ...event, url } : null;
        }}
      />
    </>
  );
}
