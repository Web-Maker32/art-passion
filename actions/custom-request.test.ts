import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  allowed: true,
  createCustomRequest: vi.fn(),
  notify: vi.fn(),
  revalidatePath: vi.fn(),
  loggerError: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/rate-limit", () => ({
  consumeRateLimit: vi.fn(async () => ({
    allowed: mocks.allowed,
    retryAfterSeconds: mocks.allowed ? 0 : 120,
  })),
}));
vi.mock("@/lib/custom-requests", () => ({
  createCustomRequest: mocks.createCustomRequest,
}));
vi.mock("@/lib/email/send-owner-custom-request", () => ({
  notifyOwnerOfCustomRequest: mocks.notify,
}));
vi.mock("@/lib/logger", () => ({
  logger: { error: mocks.loggerError, warn: vi.fn(), info: vi.fn() },
}));

import { consumeRateLimit } from "@/lib/rate-limit";
import { submitCustomRequest } from "@/actions/custom-request";
import { verifyCustomRequestUploadToken } from "@/lib/custom-request-upload-token";

const input = {
  customerName: "Ayesha Khan",
  customerPhone: "03001234567",
  customerEmail: "",
  productType: "Name banner",
  itemIdea: "Felt name banner",
  quantity: "2",
  neededBy: "",
  budget: "",
  notes: "",
  idempotencyKey: "4b0f1a4e-2a71-4a4e-9a35-8f0f6f7f1c11",
  honeypot: "",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.allowed = true;
  mocks.createCustomRequest.mockResolvedValue({
    status: "created",
    id: "req-1",
    reference: "CR-2026-ABCDEF",
  });
});

describe("submitCustomRequest", () => {
  it("saves the request, then schedules one owner email", async () => {
    const result = await submitCustomRequest(input);
    expect(result).toEqual({
      success: true,
      reference: "CR-2026-ABCDEF",
      uploadToken: expect.any(String),
    });
    expect(consumeRateLimit).toHaveBeenCalledWith("customRequest");
    expect(mocks.createCustomRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        customerPhone: "+923001234567",
        quantity: 2,
        budget: null,
      }),
      input.idempotencyKey,
    );
    // The idempotency key and honeypot are not stored as request details.
    const saved = mocks.createCustomRequest.mock.calls[0][0];
    expect(saved).not.toHaveProperty("honeypot");
    expect(saved).not.toHaveProperty("idempotencyKey");
    expect(mocks.notify).toHaveBeenCalledTimes(1);
    expect(mocks.notify).toHaveBeenCalledWith("req-1", 0);
  });

  it("gives a new request an upload token for that request only", async () => {
    const result = await submitCustomRequest(input, 2);
    if (!result.success || !result.uploadToken) throw new Error("no token");
    expect(verifyCustomRequestUploadToken(result.uploadToken)).toBe("req-1");
    // The owner email gets the number of photos chosen, nothing more.
    expect(mocks.notify).toHaveBeenCalledWith("req-1", 2);
  });

  it("ignores an invalid photo count", async () => {
    await submitCustomRequest(input, 9);
    expect(mocks.notify).toHaveBeenCalledWith("req-1", 0);
  });

  it("returns the first reference for a repeat and sends no second email", async () => {
    mocks.createCustomRequest.mockResolvedValue({
      status: "duplicate",
      id: "req-1",
      reference: "CR-2026-ABCDEF",
    });
    const result = await submitCustomRequest(input, 1);
    // A repeat never gets a token, so it cannot attach photos.
    expect(result).toEqual({
      success: true,
      reference: "CR-2026-ABCDEF",
      uploadToken: null,
    });
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it("stops at the rate limit before validating or saving", async () => {
    mocks.allowed = false;
    const result = await submitCustomRequest(input);
    expect(result).toMatchObject({ success: false, retryAfterSeconds: 120 });
    expect(mocks.createCustomRequest).not.toHaveBeenCalled();
  });

  it("silently rejects a filled honeypot", async () => {
    const result = await submitCustomRequest({ ...input, honeypot: "x" });
    expect(result).toEqual({
      success: false,
      message: "We could not send your request.",
    });
    expect(mocks.createCustomRequest).not.toHaveBeenCalled();
  });

  it("returns field errors for invalid details", async () => {
    const result = await submitCustomRequest({
      ...input,
      customerPhone: "123",
      quantity: "0",
    });
    expect(result).toMatchObject({
      success: false,
      fieldErrors: {
        customerPhone: expect.any(String),
        quantity: expect.any(String),
      },
    });
    expect(mocks.createCustomRequest).not.toHaveBeenCalled();
  });

  it("points at the product when it is no longer in the shop", async () => {
    mocks.createCustomRequest.mockResolvedValue({
      status: "product_unavailable",
    });
    await expect(submitCustomRequest(input)).resolves.toMatchObject({
      success: false,
      fieldErrors: { baseProductSlug: expect.stringContaining("no longer") },
    });
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it("logs a fixed message and never echoes details when saving fails", async () => {
    mocks.createCustomRequest.mockRejectedValue(
      new Error("insert failed for Ayesha Khan 03001234567"),
    );
    const result = await submitCustomRequest(input);
    expect(result).toEqual({
      success: false,
      message:
        "We could not send your request. Please try again or message us on WhatsApp.",
    });
    expect(mocks.loggerError).toHaveBeenCalledWith("custom_request_failed");
    expect(mocks.notify).not.toHaveBeenCalled();
  });
});
