// @vitest-environment node
import { vi } from "vitest";
import { testSentryRuntime } from "./__fixtures__/sentry-runtime-suite";

testSentryRuntime({
  runtime: "server",
  loadSdk: () =>
    vi.importActual("../node_modules/@sentry/nextjs/build/cjs/index.server.js"),
  loadConfig: () => import("../sentry.server.config"),
});
