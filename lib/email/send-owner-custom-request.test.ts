import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { sendMock, findUniqueMock, updateMock } = vi.hoisted(() => ({
  sendMock: vi.fn(),
  findUniqueMock: vi.fn(),
  updateMock: vi.fn(),
}));

vi.mock("resend", () => ({
  Resend: class {
    emails = { send: sendMock };
  },
}));
vi.mock("@/lib/db", () => ({
  prisma: {
    customRequest: { findUnique: findUniqueMock, update: updateMock },
  },
}));

import { env } from "@/lib/env";
import { sendOwnerCustomRequestEmail } from "@/lib/email/send-owner-custom-request";

const mutableEnv = env as unknown as Record<string, string | undefined>;

const row = {
  reference: "CR-2026-ABCDEF",
  createdAt: new Date("2026-12-02T08:00:00Z"),
  customerName: "Ayesha <b>Khan</b>",
  customerPhone: "+923001234567",
  customerEmail: null,
  itemIdea: "Felt name banner",
  quantity: 2,
  productType: null,
  baseProductTitle: null,
  theme: null,
  colours: [],
  coloursSize: "Pink, 60 cm",
  size: null,
  itemsInside: [],
  personalisation: null,
  ageRange: null,
  giftWrap: false,
  giftNote: null,
  neededBy: new Date("2026-12-20T00:00:00Z"),
  budget: 2500,
  notes: null,
};

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  sendMock.mockReset();
  findUniqueMock.mockReset().mockResolvedValue(row);
  updateMock.mockReset().mockResolvedValue({ id: "req-1" });
  mutableEnv.RESEND_API_KEY = "re_test_key";
  mutableEnv.ORDER_NOTIFY_EMAIL = "owner@example.com";
  mutableEnv.EMAIL_FROM = "Art Passion <orders@example.com>";
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("sendOwnerCustomRequestEmail", () => {
  it("sends once with a stable idempotency key and records the time", async () => {
    sendMock.mockResolvedValue({ data: { id: "e1" }, error: null });

    await expect(sendOwnerCustomRequestEmail("req-1")).resolves.toEqual({
      status: "sent",
    });
    expect(sendMock).toHaveBeenCalledTimes(1);
    const [payload, options] = sendMock.mock.calls[0];
    expect(options).toEqual({ idempotencyKey: "custom-request/req-1" });
    expect(payload.subject).toBe("New custom request CR-2026-ABCDEF");
    expect(payload.html).toContain("/admin/requests/req-1");
    expect(payload.html).toContain("Ayesha &lt;b&gt;Khan&lt;/b&gt;");
    expect(payload.text).toContain("0300 1234567");
    expect(payload.text).toContain("20 Dec 2026");
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "req-1" },
        data: { ownerNotifiedAt: expect.any(Date) },
      }),
    );
  });

  it("retries once with the same key, then leaves the request unconfirmed", async () => {
    sendMock.mockRejectedValue(new Error("network down"));

    await expect(sendOwnerCustomRequestEmail("req-1")).resolves.toEqual({
      status: "failed",
    });
    expect(sendMock).toHaveBeenCalledTimes(2);
    expect(sendMock.mock.calls[1][1]).toEqual({
      idempotencyKey: "custom-request/req-1",
    });
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("skips without touching the database when email is not configured", async () => {
    mutableEnv.RESEND_API_KEY = "";
    await expect(sendOwnerCustomRequestEmail("req-1")).resolves.toEqual({
      status: "skipped",
    });
    expect(findUniqueMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("never throws, even if recording the send time fails", async () => {
    sendMock.mockResolvedValue({ data: { id: "e1" }, error: null });
    updateMock.mockRejectedValue(new Error("db down"));
    await expect(sendOwnerCustomRequestEmail("req-1")).resolves.toEqual({
      status: "failed",
    });
  });
});
