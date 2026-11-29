// This file configures the initialization of Sentry on the server.
// The config you add here will be used whenever the server handles a request.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";
import { sentryPrivacyOptions } from "@/lib/sentry-privacy";

const dsn = process.env.SENTRY_DSN?.trim();

if (dsn) {
  Sentry.init({
    ...sentryPrivacyOptions,
    dsn,
    environment: process.env.VERCEL_ENV || process.env.NODE_ENV,
    // Never add Sentry trace headers to requests to other companies' services.
    tracePropagationTargets: [],
  });
}
