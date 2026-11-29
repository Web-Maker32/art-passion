import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  COOKIE,
  ORDER_PATH,
  ORDER_URL,
  PRIVATE_TEXT,
  PRIVATE_VALUES,
} from "./sentry-capture";

type Sdk = typeof import("@sentry/nextjs");
type Item = [Record<string, unknown>, Record<string, unknown>];
type Envelope = [Record<string, unknown>, Item[]];
type InitOptions = Record<string, unknown>;

// A reserved domain that never resolves. The test transport has no network.
const FAKE_DSN = "https://0123456789abcdef0123456789abcdef@sentry.invalid/1";

/**
 * Runs a real Sentry config file against the real SDK build for one runtime.
 * Only the transport is replaced: envelopes are stored exactly where the SDK
 * would otherwise send them.
 */
export function testSentryRuntime({
  runtime,
  loadSdk,
  loadConfig,
}: {
  runtime: "browser" | "server" | "edge";
  loadSdk: () => Promise<unknown>;
  loadConfig: () => Promise<unknown>;
}) {
  const sent: Envelope[] = [];
  let options: InitOptions;
  let sentry: Sdk;

  const items = (type: string) =>
    sent.flatMap(([, all]) => all.filter(([header]) => header.type === type));

  const expectNothingPrivate = () => {
    const text = JSON.stringify(sent);
    for (const value of PRIVATE_VALUES) expect(text).not.toContain(value);
  };

  describe(`Sentry privacy in the ${runtime} runtime`, () => {
    beforeAll(async () => {
      vi.stubEnv("SENTRY_DSN", FAKE_DSN);
      vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", FAKE_DSN);
      // Customers land on the URL containing the token right after checkout.
      if (runtime === "browser")
        window.history.replaceState({}, "", ORDER_PATH);

      sentry = (await loadSdk()) as Sdk;
      const init = sentry.init as (options: InitOptions) => unknown;
      vi.doMock("@sentry/nextjs", () => ({
        ...sentry,
        init(configured: InitOptions) {
          options = configured;
          return init({
            ...configured,
            // Sample every trace so that the span checks always run.
            tracesSampleRate: 1,
            transport: () => ({
              send: async (envelope: Envelope) => {
                sent.push(JSON.parse(JSON.stringify(envelope)));
                return { statusCode: 200 };
              },
              flush: async () => true,
            }),
          });
        },
      }));
      await loadConfig();
    });

    it("starts with the privacy gate and without Replay", () => {
      const client = sentry.getClient();
      expect(
        client?.getIntegrationByName("ArtPassionPrivacyGate"),
      ).toBeDefined();
      expect(client?.getIntegrationByName("Replay")).toBeUndefined();
      expect(options).not.toHaveProperty("replaysSessionSampleRate");
      expect(options).not.toHaveProperty("replaysOnErrorSampleRate");
    });

    it("sends an error without cookies, tokens or customer details", async () => {
      sentry.withScope((scope) => {
        scope.setUser({
          email: "ayesha@example.test",
          ip_address: "203.0.113.9",
        });
        scope.setTag("customer", "Ayesha");
        scope.setExtra("body", PRIVATE_TEXT);
        scope.setContext("order", { url: ORDER_URL, cookie: COOKIE });
        scope.setSDKProcessingMetadata({
          normalizedRequest: {
            url: ORDER_URL,
            method: "GET",
            query_string: ORDER_PATH.split("?")[1],
            headers: {
              cookie: COOKIE,
              referer: ORDER_URL,
              "user-agent": "PrivateAgent",
              "x-forwarded-for": "203.0.113.9",
            },
            data: PRIVATE_TEXT,
          },
        });
        sentry.addBreadcrumb({
          category: "navigation",
          message: PRIVATE_TEXT,
          data: { from: ORDER_URL, to: ORDER_URL, body: PRIVATE_TEXT },
        });
        sentry.captureException(new TypeError(PRIVATE_TEXT));
      });
      await sentry.flush(1000);

      const text = JSON.stringify(items("event"));
      expect(items("event")).toHaveLength(1);
      expect(text).toContain("TypeError");
      expect(text).toContain("/order/:param");
      expect(text).toContain('"infer_ip":"never"');
      expectNothingPrivate();
    });

    it("cleans the SDK's internal errors, which skip beforeSend", async () => {
      const before = items("event").length;
      sentry.captureException(new Error(PRIVATE_TEXT), {
        data: { __sentry__: true },
      } as never);
      await sentry.flush(1000);

      expect(items("event")).toHaveLength(before + 1);
      expectNothingPrivate();
    });

    it("sends spans, including renamed ones, without private values", async () => {
      sentry.startSpan(
        {
          name: `GET ${ORDER_PATH}`,
          op: "test.order",
          forceTransaction: true,
          attributes: {
            "url.full": ORDER_URL,
            "http.request.header.cookie": COOKIE,
            "db.query.text": PRIVATE_TEXT,
            "http.route": "/order/[orderNumber]",
          },
        },
        (root) => {
          sentry.startSpan({ name: PRIVATE_TEXT, op: "test.child" }, () => {});
          root.updateName(PRIVATE_TEXT);
        },
      );
      await sentry.flush(1000);

      const text = JSON.stringify(items("span"));
      expect(text).toContain("test.order");
      expect(text).toContain("test.child");
      expect(text).toContain("/order/[orderNumber]");
      expectNothingPrivate();
    });

    it("never sends the original span when span cleanup fails", async () => {
      let sabotaged = false;
      // Makes this span unreadable to the cleaner, just before it runs.
      const stop = sentry.getClient()!.on("processSpan", (span) => {
        if (span.attributes["sentry.op"] !== "test.unreadable") return;
        sabotaged = true;
        const attributes = span.attributes;
        let reads = 0;
        Object.defineProperty(span, "attributes", {
          enumerable: true,
          configurable: true,
          get() {
            reads += 1;
            if (reads === 1) throw new Error(PRIVATE_TEXT);
            return attributes;
          },
        });
      });
      sentry.startSpan(
        { name: PRIVATE_TEXT, op: "test.unreadable", forceTransaction: true },
        () => {},
      );
      await sentry.flush(1000);
      stop();

      expect(sabotaged).toBe(true);
      expect(JSON.stringify(sent)).not.toContain("test.unreadable");
      expectNothingPrivate();
    });

    it("sends no logs or metrics", async () => {
      sentry.logger.info(PRIVATE_TEXT);
      sentry.metrics.count("orders", 1, { attributes: { name: PRIVATE_TEXT } });
      await sentry.flush(1000);

      expect(items("log")).toEqual([]);
      expect(items("trace_metric")).toEqual([]);
      expectNothingPrivate();
    });

    if (runtime === "browser") {
      it("sends reports without cookies or a referrer", () => {
        expect(options.transportOptions).toEqual({
          fetchOptions: { credentials: "omit", referrerPolicy: "no-referrer" },
        });
      });

      it("filters a page URL used as a stack frame's file", async () => {
        const before = items("event").length;
        const error = new Error("Test failure");
        error.stack = `Error: Test failure\n    at submit (${ORDER_URL}:1:2)`;
        sentry.captureException(error);
        await sentry.flush(1000);

        expect(items("event")).toHaveLength(before + 1);
        expect(JSON.stringify(items("event").at(-1))).toContain('"lineno":1');
        expectNothingPrivate();
      });
      return;
    }

    it("cleans errors reported by Next's onRequestError hook", async () => {
      const before = items("event").length;
      sentry.captureRequestError(
        new Error(PRIVATE_TEXT),
        {
          path: ORDER_PATH,
          method: "GET",
          headers: { cookie: COOKIE, referer: ORDER_URL },
        },
        {
          routerKind: "App Router",
          routePath: "/(shop)/order/[orderNumber]",
          routeType: "render",
        },
      );
      await sentry.flush(1000);

      expect(items("event")).toHaveLength(before + 1);
      expect(items("event").at(-1)?.[1].transaction).toBe(
        "GET /(shop)/order/[orderNumber]",
      );
      expectNothingPrivate();
    });

    it("adds no trace headers to requests to other services", () => {
      expect(options.tracePropagationTargets).toEqual([]);
    });
  });
}
