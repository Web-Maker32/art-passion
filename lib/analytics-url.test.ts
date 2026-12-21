import { describe, expect, it } from "vitest";
import { redactAnalyticsUrl } from "@/lib/analytics-url";

const base = "https://art-passion.vercel.app";

describe("redactAnalyticsUrl", () => {
  it("keeps ordinary shop pages as they are", () => {
    expect(redactAnalyticsUrl(`${base}/products/felt-book`)).toBe(
      `${base}/products/felt-book`,
    );
    expect(redactAnalyticsUrl(`${base}/`)).toBe(`${base}/`);
  });

  it("drops the order access token and hides the order number", () => {
    expect(
      redactAnalyticsUrl(`${base}/order/AP-2026-0003?token=secret-value`),
    ).toBe(`${base}/order/[orderNumber]`);
  });

  it("hides order numbers in account order pages", () => {
    expect(redactAnalyticsUrl(`${base}/account/orders/AP-2026-0010`)).toBe(
      `${base}/account/orders/[orderNumber]`,
    );
  });

  it("drops search text, notices and hashes", () => {
    expect(redactAnalyticsUrl(`${base}/search?q=my+name`)).toBe(`${base}/search`);
    expect(redactAnalyticsUrl(`${base}/account?notice=x#details`)).toBe(
      `${base}/account`,
    );
  });

  it("does not touch paths that only start like order pages", () => {
    expect(redactAnalyticsUrl(`${base}/orders-help`)).toBe(`${base}/orders-help`);
  });

  it("sends nothing for admin pages", () => {
    expect(redactAnalyticsUrl(`${base}/admin`)).toBeNull();
    expect(redactAnalyticsUrl(`${base}/admin/orders/AP-2026-0003`)).toBeNull();
    expect(redactAnalyticsUrl(`${base}/administer-help`)).toBe(
      `${base}/administer-help`,
    );
  });

  it("sends nothing for a URL it cannot read", () => {
    expect(redactAnalyticsUrl("not a url")).toBeNull();
  });
});
