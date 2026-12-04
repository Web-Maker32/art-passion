import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { CUSTOM_REQUEST_UPLOAD_TOKEN_TTL_MS } from "@/lib/custom-request-images";
import { env } from "@/lib/env";

/**
 * A short-lived, signed token that lets the browser attach photos to the one
 * custom request it has just saved. Nothing is stored: the token carries the
 * request id and an expiry, signed with HMAC-SHA256. The "custom-request-
 * upload" label keeps these signatures separate from order access tokens,
 * which use the same secret.
 */

const LABEL = "custom-request-upload:v1";

function sign(payload: string): string {
  return createHmac("sha256", env.ORDER_ACCESS_SECRET)
    .update(`${LABEL}:${payload}`)
    .digest("base64url");
}

export function createCustomRequestUploadToken(
  requestId: string,
  now: number = Date.now(),
): string {
  const payload = `${requestId}.${now + CUSTOM_REQUEST_UPLOAD_TOKEN_TTL_MS}`;
  return `${Buffer.from(payload).toString("base64url")}.${sign(payload)}`;
}

/** The request id the token was issued for, or null if invalid or expired. */
export function verifyCustomRequestUploadToken(
  token: string,
  now: number = Date.now(),
): string | null {
  if (token.length > 512) return null;
  const match = /^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!match) return null;
  const payload = Buffer.from(match[1], "base64url").toString("utf8");
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(match[2]);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    return null;
  }
  const parts = /^([A-Za-z0-9_-]{1,128})\.(\d{1,16})$/.exec(payload);
  if (!parts) return null;
  const expiresAt = Number(parts[2]);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= now) return null;
  return parts[1];
}
