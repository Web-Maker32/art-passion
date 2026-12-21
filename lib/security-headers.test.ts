// @vitest-environment node
import { describe, expect, it } from "vitest";
import config from "@/next.config";

async function globalHeaders() {
  const rules = await config.headers!();
  const all = rules.find((rule) => rule.source === "/:path*");
  return new Map(all?.headers.map(({ key, value }) => [key, value]));
}

describe("security headers", () => {
  it("enforces the CSP directives that cannot break the shop's own pages", async () => {
    const enforced = (await globalHeaders()).get("Content-Security-Policy");
    expect(enforced).toBeDefined();
    for (const directive of [
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ]) {
      expect(enforced).toContain(directive);
    }
    // Script and style rules stay report-only until they are reviewed.
    expect(enforced).not.toMatch(/script-src|style-src|default-src/);
  });

  it("keeps the full policy in report-only mode", async () => {
    const reportOnly = (await globalHeaders()).get(
      "Content-Security-Policy-Report-Only",
    );
    expect(reportOnly).toContain("default-src 'self'");
    expect(reportOnly).toContain("script-src 'self'");
  });

  it("keeps the other protective headers", async () => {
    const headers = await globalHeaders();
    expect(headers.get("X-Frame-Options")).toBe("DENY");
    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headers.get("Referrer-Policy")).toBe(
      "strict-origin-when-cross-origin",
    );
  });

  it("never caches admin pages or order pages", async () => {
    const rules = await config.headers!();
    for (const source of ["/admin/:path*", "/order/:orderNumber*"]) {
      const values = rules.find((rule) => rule.source === source)?.headers;
      expect(values).toEqual(
        expect.arrayContaining([{ key: "Cache-Control", value: "no-store" }]),
      );
    }
  });

  it("sends no referrer from pages that show an order number", async () => {
    const rules = await config.headers!();
    for (const source of ["/order/:orderNumber*", "/account/orders/:path*"]) {
      const values = rules.find((rule) => rule.source === source)?.headers;
      expect(values).toEqual(
        expect.arrayContaining([{ key: "Referrer-Policy", value: "no-referrer" }]),
      );
    }
  });
});
