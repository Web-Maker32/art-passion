import { vi } from "vitest";
import { testSentryRuntime } from "./__fixtures__/sentry-runtime-suite";

testSentryRuntime({
  runtime: "browser",
  loadSdk: () =>
    vi.importActual("../node_modules/@sentry/nextjs/build/cjs/index.client.js"),
  loadConfig: () => import("../instrumentation-client"),
});
