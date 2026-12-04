import { describe, expect, it } from "vitest";
import {
  cleanBreadcrumb,
  cleanEnvelope,
  cleanEvent,
  cleanPath,
  cleanSpan,
  sentryPrivacyOptions,
} from "@/lib/sentry-privacy";
import {
  COOKIE,
  ORDER_NUMBER,
  ORDER_URL,
  PRIVATE_TEXT,
  PRIVATE_VALUES,
  TOKEN,
} from "./__fixtures__/sentry-capture";

/** Throws a message containing private text whenever it is read. */
function unreadable(): never {
  const fail = () => {
    throw new Error(PRIVATE_TEXT);
  };
  return new Proxy({}, { get: fail, ownKeys: fail, has: fail }) as never;
}

function expectClean(value: unknown) {
  const text = JSON.stringify(value) ?? "";
  for (const secret of PRIVATE_VALUES) expect(text).not.toContain(secret);
}

describe("cleanPath", () => {
  it.each([
    [ORDER_URL, "/order/:param"],
    [`/order/${ORDER_NUMBER}#token=${TOKEN}`, "/order/:param"],
    [`/order/${ORDER_NUMBER}?a=1\n&token=${TOKEN}`, "/order/:param"],
    ["/order/[orderNumber]", "/order/[orderNumber]"],
    ["/search?q=Ayesha", "/search"],
    ["/custom-order", "/custom-order"],
    ["/admin/requests/cmabc123xyz", "/admin/requests/:param"],
    ["/admin/requests/[id]", "/admin/requests/[id]"],
    ["/admin/requests?status=NEW", "/admin/requests"],
    ["/Ayesha/%2B923001234567", "/:param/:param"],
    ["/", "/"],
    ["Ayesha", undefined],
    [undefined, undefined],
  ])("cleans %j", (input, expected) => {
    expect(cleanPath(input)).toBe(expected);
  });
});

describe("cleanEvent", () => {
  it("keeps what is needed to find the bug and nothing else", () => {
    const file = "https://shop.test/_next/static/chunks/app.js";
    const debugId = "12345678-1234-4234-8234-123456789012";
    const cleaned = cleanEvent({
      event_id: "a".repeat(32),
      transaction: `GET /order/${ORDER_NUMBER}`,
      message: PRIVATE_TEXT,
      user: { email: "ayesha@example.test" },
      request: { url: ORDER_URL, cookies: { name: COOKIE } },
      extra: { PRIVATE_TEXT },
      tags: { name: "Ayesha" },
      fingerprint: [PRIVATE_TEXT],
      future_field: PRIVATE_TEXT,
      exception: {
        values: [
          {
            type: "TypeError",
            value: PRIVATE_TEXT,
            stacktrace: {
              frames: [
                {
                  filename: `${file}?token=${TOKEN}`,
                  abs_path: file,
                  function: "submitOrder",
                  lineno: 4,
                  vars: { PRIVATE_TEXT },
                  context_line: PRIVATE_TEXT,
                },
                { filename: ORDER_URL, function: TOKEN },
              ],
            },
          },
        ],
      },
      debug_meta: {
        images: [{ type: "sourcemap", code_file: file, debug_id: debugId }],
      },
    });

    expect(cleaned).toMatchObject({
      transaction: "GET /order/:param",
      exception: {
        values: [
          {
            type: "TypeError",
            value: "[Filtered]",
            stacktrace: {
              frames: [
                { filename: file, abs_path: file, function: "submitOrder" },
                { filename: "[Filtered]" },
              ],
            },
          },
        ],
      },
      debug_meta: { images: [{ code_file: file, debug_id: debugId }] },
    });
    expectClean(cleaned);
  });

  it("drops custom request references from labels and frames", () => {
    const reference = "CR-2026-7K4MQX";
    const cleaned = cleanEvent({
      event_id: "b".repeat(32),
      transaction: "POST /custom-order",
      exception: {
        values: [
          {
            type: reference,
            value: `Duplicate ${reference}`,
            stacktrace: {
              frames: [{ filename: "app.js", function: reference }],
            },
          },
        ],
      },
    });
    expect(JSON.stringify(cleaned)).not.toContain(reference);
    expect(cleaned).toMatchObject({ transaction: "POST /custom-order" });
  });
});

describe("failing closed", () => {
  it("drops events and breadcrumbs that cannot be cleaned", () => {
    expect(cleanEvent(unreadable())).toBeNull();
    expect(cleanBreadcrumb(unreadable())).toBeNull();
    expect(sentryPrivacyOptions.beforeSend(unreadable())).toBeNull();
    expect(sentryPrivacyOptions.beforeBreadcrumb(unreadable())).toBeNull();
  });

  it("drops an event when only a nested value cannot be read", () => {
    const event = { exception: { values: [unreadable()] } };
    expect(cleanEvent(event)).toBeNull();
  });

  it.each([
    ["unreadable", unreadable],
    ["null", () => null],
    ["undefined", () => undefined],
    ["text", () => PRIVATE_TEXT],
  ])("replaces an unusable span (%s) with a blank one", (_kind, makeSpan) => {
    const span = makeSpan();
    const cleaned = cleanSpan(span);
    expect(cleaned).toMatchObject({
      trace_id: "",
      span_id: "",
      name: "[Filtered]",
      attributes: {},
    });
    expect(Object.is(cleaned, span)).toBe(false);
    expectClean(cleaned);
  });

  it("drops blank replacement spans and unreadable items at the gate", () => {
    const envelope = [
      { trace: { transaction: PRIVATE_TEXT } },
      [
        [{ type: "span" }, { items: [cleanSpan(unreadable()), unreadable()] }],
        [{ type: "event" }, unreadable()],
        unreadable(),
      ],
    ];
    cleanEnvelope(envelope);
    expect(envelope).toEqual([{ sdk: {} }, []]);
  });

  it("empties the whole envelope when its headers cannot be read", () => {
    const envelope = [unreadable(), [[{ type: "event" }, { message: "x" }]]];
    cleanEnvelope(envelope);
    expect(envelope).toEqual([{}, []]);
  });

  it("throws, so the SDK sends nothing, if the envelope cannot be changed", () => {
    const envelope = Object.freeze([{}, [[{ type: "log" }, PRIVATE_TEXT]]]);
    expect(() => cleanEnvelope(envelope)).toThrow(TypeError);
  });
});

describe("cleanEnvelope", () => {
  it("drops every item type that is not on the allowlist", () => {
    const types = [
      ...["transaction", "log", "trace_metric", "replay_event", "profile"],
      ...["replay_recording", "attachment", "feedback", "user_report"],
      ...["check_in", "raw_security", "something_new"],
    ];
    const envelope = [{}, types.map((type) => [{ type }, PRIVATE_TEXT])];
    cleanEnvelope(envelope);
    expect(envelope[1]).toEqual([]);
  });

  it("keeps session counts but not who the visitor was", () => {
    const envelope = [
      {},
      [
        [
          { type: "session" },
          {
            sid: "b".repeat(32),
            did: "ayesha@example.test",
            status: "ok",
            errors: 1,
            attrs: {
              release: "abc123",
              ip_address: "203.0.113.9",
              user_agent: "PrivateAgent",
            },
          },
        ],
      ],
    ];
    cleanEnvelope(envelope);
    expect(envelope[1]).toEqual([
      [
        { type: "session" },
        {
          sid: "b".repeat(32),
          status: "ok",
          errors: 1,
          attrs: { release: "abc123" },
        },
      ],
    ]);
  });
});
