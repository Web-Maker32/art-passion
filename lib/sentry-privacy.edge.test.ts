// @vitest-environment node
import { vi } from "vitest";
import { testSentryRuntime } from "./__fixtures__/sentry-runtime-suite";

testSentryRuntime({
  runtime: "edge",
  loadSdk: () =>
    vi.importActual("../node_modules/@sentry/nextjs/build/cjs/edge/index.js"),
  loadConfig: () => import("../sentry.edge.config"),
});
