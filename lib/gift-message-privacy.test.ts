// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cleanBreadcrumb, cleanEvent } from "@/lib/sentry-privacy";

const GIFT_MESSAGE = "Happy birthday Zara, love from Ammi";

describe("the gift message stays out of Sentry", () => {
  it("is dropped from an error event wherever it appears", () => {
    const cleaned = cleanEvent({
      event_id: "a".repeat(32),
      message: GIFT_MESSAGE,
      exception: {
        values: [{ type: "Error", value: `Checkout failed: ${GIFT_MESSAGE}` }],
      },
      request: { data: { giftWrap: true, giftNote: GIFT_MESSAGE } },
      extra: { giftNote: GIFT_MESSAGE },
      contexts: { form: { giftNote: GIFT_MESSAGE } },
      breadcrumbs: [{ category: "ui.input", message: GIFT_MESSAGE }],
      tags: { gift: GIFT_MESSAGE },
      user: { username: GIFT_MESSAGE },
    });
    expect(JSON.stringify(cleaned)).not.toContain("Zara");
  });

  it("is dropped from breadcrumbs", () => {
    const cleaned = cleanBreadcrumb({
      category: "fetch",
      message: GIFT_MESSAGE,
      data: {
        url: `/checkout?note=${encodeURIComponent(GIFT_MESSAGE)}`,
        body: GIFT_MESSAGE,
      },
    });
    expect(JSON.stringify(cleaned)).not.toContain("Zara");
  });
});

describe("the gift message stays out of logs and URLs", () => {
  it("is never passed to the logger, which only takes fixed event names", () => {
    const logger = fs.readFileSync(
      path.join(process.cwd(), "lib/logger.ts"),
      "utf8",
    );
    expect(logger).toContain(
      "warn(event: Event): void { console.warn(events[event]); }",
    );
    for (const file of [
      "actions/checkout.ts",
      "lib/orders.ts",
      "lib/email/send-owner-new-order.ts",
    ]) {
      const source = fs.readFileSync(path.join(process.cwd(), file), "utf8");
      expect(source).not.toMatch(/console\.\w+\(/);
      expect(source).not.toMatch(/logger\.\w+\([^)]*giftNote/);
    }
  });

  it("is never put in the URL the checkout navigates to", () => {
    const form = fs.readFileSync(
      path.join(process.cwd(), "components/storefront/checkout-form.tsx"),
      "utf8",
    );
    const navigations = form.match(/navigate\(\s*`[^`]*`/g) ?? [];
    expect(navigations.length).toBeGreaterThan(0);
    for (const url of navigations) expect(url).not.toMatch(/gift/i);
  });
});
