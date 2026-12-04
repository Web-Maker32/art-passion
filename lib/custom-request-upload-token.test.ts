// @vitest-environment node
import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  createCustomRequestUploadToken,
  verifyCustomRequestUploadToken,
} from "@/lib/custom-request-upload-token";
import { generateOrderAccessToken } from "@/lib/crypto";

const NOW = Date.UTC(2026, 11, 3, 10, 0, 0);

describe("custom request upload token", () => {
  it("names the one request it was issued for", () => {
    const token = createCustomRequestUploadToken("cmabc123", NOW);
    expect(verifyCustomRequestUploadToken(token, NOW + 1000)).toBe("cmabc123");
  });

  it("expires after 30 minutes", () => {
    const token = createCustomRequestUploadToken("cmabc123", NOW);
    expect(verifyCustomRequestUploadToken(token, NOW + 29 * 60 * 1000)).toBe(
      "cmabc123",
    );
    expect(verifyCustomRequestUploadToken(token, NOW + 30 * 60 * 1000)).toBeNull();
  });

  it("cannot be moved to another request", () => {
    const token = createCustomRequestUploadToken("cmabc123", NOW);
    const [, signature] = token.split(".");
    const other = Buffer.from(`cmother99.${NOW + 30 * 60 * 1000}`).toString(
      "base64url",
    );
    expect(verifyCustomRequestUploadToken(`${other}.${signature}`, NOW)).toBeNull();
  });

  it("is not interchangeable with a plain signature of the same secret", () => {
    const payload = `cmabc123.${NOW + 60_000}`;
    const unlabelled = createHmac("sha256", process.env.ORDER_ACCESS_SECRET!)
      .update(payload)
      .digest("base64url");
    const token = `${Buffer.from(payload).toString("base64url")}.${unlabelled}`;
    expect(verifyCustomRequestUploadToken(token, NOW)).toBeNull();
    // An order access token is never a valid upload token.
    expect(
      verifyCustomRequestUploadToken(generateOrderAccessToken().rawToken, NOW),
    ).toBeNull();
  });

  it("rejects junk", () => {
    for (const junk of ["", ".", "a.b", "x".repeat(600)]) {
      expect(verifyCustomRequestUploadToken(junk, NOW)).toBeNull();
    }
  });
});
