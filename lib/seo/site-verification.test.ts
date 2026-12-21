import { describe, expect, it } from "vitest";
import {
  parseGoogleVerificationCode,
  siteVerificationMetadata,
} from "@/lib/seo/site-verification";

const code = "aB3_dE-fGh1234567890XyZ";

describe("parseGoogleVerificationCode", () => {
  it("accepts the bare code", () => {
    expect(parseGoogleVerificationCode(`  ${code} `)).toBe(code);
  });

  it("accepts the whole meta tag that Google shows", () => {
    expect(
      parseGoogleVerificationCode(
        `<meta name="google-site-verification" content="${code}" />`,
      ),
    ).toBe(code);
  });

  it("ignores blank, missing or odd values", () => {
    expect(parseGoogleVerificationCode(undefined)).toBeNull();
    expect(parseGoogleVerificationCode("   ")).toBeNull();
    expect(parseGoogleVerificationCode('abc"><script>x</script>')).toBeNull();
    expect(parseGoogleVerificationCode("short")).toBeNull();
  });
});

describe("siteVerificationMetadata", () => {
  it("adds the google verification tag when a code is set", () => {
    expect(siteVerificationMetadata(code)).toEqual({ verification: { google: code } });
  });

  it("adds nothing when no code is set", () => {
    expect(siteVerificationMetadata("")).toEqual({});
  });
});
