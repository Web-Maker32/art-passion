import { describe, expect, it } from "vitest";
import {
  assertProductionSiteUrl,
  productionSiteUrlProblem,
} from "@/lib/seo/production-site-url";

describe("productionSiteUrlProblem", () => {
  it.each([
    "https://artpassion.pk",
    "https://www.artpassion.pk/",
    "https://art-passion.vercel.app",
  ])("accepts the public address %s", (value) => {
    expect(productionSiteUrlProblem(value)).toBeNull();
  });

  it.each([
    [undefined, "not set"],
    ["", "not set"],
    ["   ", "not set"],
    ["artpassion.pk", "not a valid URL"],
    ["http://artpassion.pk", "https://"],
    ["https://localhost:3000", "public address"],
    ["https://127.0.0.1", "public address"],
    ["https://192.168.1.20", "public address"],
    ["https://shop.local", "public address"],
    ["https://intranet", "public address"],
  ])("rejects %j", (value, reason) => {
    expect(productionSiteUrlProblem(value)).toContain(reason);
  });
});

describe("assertProductionSiteUrl", () => {
  it("stops a Vercel production build with a localhost address", () => {
    expect(() =>
      assertProductionSiteUrl({
        VERCEL_ENV: "production",
        NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
      }),
    ).toThrow(/https/);
  });

  it("stops a Vercel production build with no address", () => {
    expect(() => assertProductionSiteUrl({ VERCEL_ENV: "production" })).toThrow(
      /not set/,
    );
  });

  it("leaves preview and local builds alone", () => {
    expect(() =>
      assertProductionSiteUrl({ VERCEL_ENV: "preview" }),
    ).not.toThrow();
    expect(() => assertProductionSiteUrl({})).not.toThrow();
  });

  it("passes a production build with a public https address", () => {
    expect(() =>
      assertProductionSiteUrl({
        VERCEL_ENV: "production",
        NEXT_PUBLIC_SITE_URL: "https://artpassion.pk",
      }),
    ).not.toThrow();
  });
});
