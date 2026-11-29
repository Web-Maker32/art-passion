// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";
import { sentryPrivacyOptions } from "@/lib/sentry-privacy";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN?.trim();

if (dsn) {
  // Session Replay is deliberately not enabled: it records page URLs, and the
  // order confirmation URL contains the order access token.
  Sentry.init({
    ...sentryPrivacyOptions,
    dsn,
    environment: process.env.VERCEL_ENV || process.env.NODE_ENV,
    // Reports go through the same-origin /monitoring tunnel, so cookies would
    // be attached by default.
    transportOptions: {
      fetchOptions: { credentials: "omit", referrerPolicy: "no-referrer" },
    },
  });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
