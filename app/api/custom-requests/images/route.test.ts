// @vitest-environment node
// Node's Request/Response parse multipart bodies; jsdom's File does not.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { mocks } = vi.hoisted(() => ({
  mocks: {
    allowed: true,
    uploadImage: vi.fn(),
    destroyImage: vi.fn(async () => ({ ok: true })),
    canAttach: vi.fn(),
    commit: vi.fn(),
    isSaved: vi.fn(async () => false),
    warn: vi.fn(),
  },
}));

vi.mock("@/lib/rate-limit", () => ({
  consumeRateLimit: vi.fn(async () => ({
    allowed: mocks.allowed,
    retryAfterSeconds: mocks.allowed ? 0 : 300,
  })),
}));
vi.mock("@/lib/storage", () => ({
  storage: { uploadImage: mocks.uploadImage, destroyImage: mocks.destroyImage },
}));
vi.mock("@/lib/custom-requests", () => ({
  canAttachCustomRequestImage: mocks.canAttach,
  commitCustomRequestImage: mocks.commit,
  isCustomRequestImageSaved: mocks.isSaved,
}));
vi.mock("@/lib/logger", () => ({
  logger: { warn: mocks.warn, error: vi.fn(), info: vi.fn() },
}));

import { POST } from "@/app/api/custom-requests/images/route";
import { createCustomRequestUploadToken } from "@/lib/custom-request-upload-token";
import { consumeRateLimit } from "@/lib/rate-limit";

const url = "https://shop.test/api/custom-requests/images";
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const asset = {
  publicId: "art-passion/custom-requests/abc",
  url: "https://res.cloudinary.com/test-cloud/image/upload/v1/art-passion/custom-requests/abc.jpg",
  bytes: 10,
  format: "jpg",
};

type Options = {
  bytes?: Uint8Array;
  type?: string;
  token?: string;
  position?: string;
  origin?: string;
  marker?: string | null;
};

function request(options: Options = {}): Request {
  const boundary = "----customrequestphototest";
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const text = (value: string) => chunks.push(encoder.encode(value));
  const field = (name: string, value: string) =>
    text(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`);
  field("token", options.token ?? createCustomRequestUploadToken("req1"));
  field("position", options.position ?? "0");
  text(
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="photo.jpg"\r\nContent-Type: ${options.type ?? "image/jpeg"}\r\n\r\n`,
  );
  chunks.push(options.bytes ?? jpeg);
  text(`\r\n--${boundary}--\r\n`);
  const body = new Uint8Array(chunks.reduce((sum, c) => sum + c.byteLength, 0));
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const headers: Record<string, string> = {
    "content-type": `multipart/form-data; boundary=${boundary}`,
    origin: options.origin ?? "https://shop.test",
    "sec-fetch-site": "same-origin",
  };
  if (options.marker !== null) {
    headers["x-custom-request-upload"] = options.marker ?? "1";
  }
  return new Request(url, {
    method: "POST",
    body: body.buffer as ArrayBuffer,
    headers,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.allowed = true;
  mocks.uploadImage.mockResolvedValue(asset);
  mocks.destroyImage.mockResolvedValue({ ok: true });
  mocks.canAttach.mockResolvedValue({ status: "ok" });
  mocks.commit.mockResolvedValue({ status: "ok" });
  mocks.isSaved.mockResolvedValue(false);
});

describe("POST /api/custom-requests/images", () => {
  it("stores a genuine photo in the custom requests folder with metadata stripped", async () => {
    const response = await POST(request({ position: "1" }));
    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({ success: true, position: 1 });
    expect(mocks.uploadImage).toHaveBeenCalledWith(jpeg, "image/jpeg", {
      folder: "art-passion/custom-requests",
      stripMetadata: true,
      access: "authenticated",
    });
    expect(mocks.commit).toHaveBeenCalledWith({
      requestId: "req1",
      position: 1,
      asset,
    });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("refuses a cross-site request before reading anything", async () => {
    expect((await POST(request({ origin: "https://evil.test" }))).status).toBe(403);
    expect((await POST(request({ marker: null }))).status).toBe(403);
    expect(consumeRateLimit).not.toHaveBeenCalled();
    expect(mocks.uploadImage).not.toHaveBeenCalled();
  });

  it("stops at the rate limit", async () => {
    mocks.allowed = false;
    const response = await POST(request());
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("300");
    expect(mocks.uploadImage).not.toHaveBeenCalled();
  });

  it("rejects a forged, expired or missing token", async () => {
    const forged = createCustomRequestUploadToken("req1").replace(/.$/, (c) =>
      c === "A" ? "B" : "A",
    );
    const expired = createCustomRequestUploadToken("req1", Date.now() - 31 * 60 * 1000);
    for (const token of [forged, expired, "nope"]) {
      const response = await POST(request({ token }));
      expect(response.status).toBe(403);
    }
    expect(mocks.uploadImage).not.toHaveBeenCalled();
  });

  it("checks the real content, not the declared type", async () => {
    const fake = new TextEncoder().encode("<svg></svg> not a photo");
    const response = await POST(request({ bytes: fake }));
    expect(response.status).toBe(415);
    expect(mocks.uploadImage).not.toHaveBeenCalled();
  });

  it("refuses a file over 4 MB", async () => {
    const big = new Uint8Array(4_000_001);
    big.set(jpeg);
    const response = await POST(request({ bytes: big }));
    expect(response.status).toBe(413);
    expect(mocks.uploadImage).not.toHaveBeenCalled();
  });

  it("allows positions 0 to 2 only", async () => {
    expect((await POST(request({ position: "3" }))).status).toBe(400);
    expect(mocks.uploadImage).not.toHaveBeenCalled();
  });

  it("stops when the request already has 3 photos or that position", async () => {
    mocks.canAttach.mockResolvedValue({ status: "full" });
    expect((await POST(request())).status).toBe(409);
    mocks.canAttach.mockResolvedValue({ status: "not_found" });
    expect((await POST(request())).status).toBe(404);
    expect(mocks.uploadImage).not.toHaveBeenCalled();
  });

  it("deletes the stored photo when the save loses a race", async () => {
    mocks.commit.mockResolvedValue({ status: "taken" });
    const response = await POST(request());
    expect(response.status).toBe(409);
    expect(mocks.destroyImage).toHaveBeenCalledWith(
      asset.publicId,
      "authenticated",
    );
  });

  it("deletes the stored photo when saving fails, unless it was saved", async () => {
    mocks.commit.mockRejectedValue(new Error("db down"));
    expect((await POST(request())).status).toBe(503);
    expect(mocks.destroyImage).toHaveBeenCalledWith(
      asset.publicId,
      "authenticated",
    );

    mocks.destroyImage.mockClear();
    mocks.isSaved.mockResolvedValue(true);
    expect((await POST(request())).status).toBe(503);
    expect(mocks.destroyImage).not.toHaveBeenCalled();
  });

  it("reports a failed upload without details", async () => {
    mocks.uploadImage.mockRejectedValue(new Error("secret provider detail"));
    const response = await POST(request());
    expect(response.status).toBe(502);
    const body = JSON.stringify(await response.json());
    expect(body).not.toContain("secret provider detail");
    expect(mocks.warn).toHaveBeenCalledWith("upload_failed");
  });
});
