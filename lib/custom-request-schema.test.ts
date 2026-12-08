import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildCustomRequestWhatsAppMessage,
  customRequestSchema,
  todayInPakistan,
} from "@/lib/custom-request-schema";

const valid = {
  customerName: "Ayesha Khan",
  customerPhone: "0300 1234567",
  customerEmail: "",
  itemIdea: "Felt name banner for a nursery",
  quantity: "2",
  coloursSize: "",
  neededBy: "",
  budget: "",
  notes: "",
  idempotencyKey: "4b0f1a4e-2a71-4a4e-9a35-8f0f6f7f1c11",
  honeypot: "",
};

function errorsFor(input: Record<string, unknown>) {
  const result = customRequestSchema.safeParse({ ...valid, ...input });
  return result.success
    ? {}
    : Object.fromEntries(
        result.error.issues.map((issue) => [issue.path[0], issue.message]),
      );
}

afterEach(() => {
  vi.useRealTimers();
});

describe("customRequestSchema", () => {
  it("accepts the required fields and normalises the phone", () => {
    const result = customRequestSchema.parse(valid);
    expect(result).toMatchObject({
      customerPhone: "+923001234567",
      quantity: 2,
      budget: null,
      customerEmail: "",
    });
  });

  it.each(["12345", "0423 1234567", "+44 7700 900123"])(
    "rejects a phone that is not a Pakistani mobile: %s",
    (customerPhone) => {
      expect(errorsFor({ customerPhone })).toHaveProperty("customerPhone");
    },
  );

  it.each([
    ["0", false],
    ["1", true],
    ["500", true],
    ["501", false],
    ["2.5", false],
    ["abc", false],
  ])("quantity %s valid=%s", (quantity, ok) => {
    expect("quantity" in errorsFor({ quantity })).toBe(!ok);
  });

  it.each([
    ["2500", 2500],
    ["2,500", 2500],
    ["Rs 2,500", 2500],
    ["rs.1200", 1200],
  ])("reads the budget %j as whole rupees", (budget, rupees) => {
    expect(customRequestSchema.parse({ ...valid, budget }).budget).toBe(
      rupees,
    );
  });

  it.each(["2500.50", "-100", "0", "10000001", "two thousand"])(
    "rejects the budget %j",
    (budget) => {
      expect(errorsFor({ budget })).toHaveProperty("budget");
    },
  );

  it("rejects a date in the past and accepts today, using Pakistan time", () => {
    vi.useFakeTimers();
    // 20:30 UTC on 1 Dec is already 2 Dec in Pakistan (UTC+5).
    vi.setSystemTime(new Date("2026-12-01T20:30:00Z"));
    expect(todayInPakistan()).toBe("2026-12-02");
    expect(errorsFor({ neededBy: "2026-12-01" })).toHaveProperty("neededBy");
    expect(errorsFor({ neededBy: "2026-12-02" })).toEqual({});
  });

  it.each(["2026-02-30", "02/12/2026", "tomorrow"])(
    "rejects the date %j",
    (neededBy) => {
      expect(errorsFor({ neededBy })).toHaveProperty("neededBy");
    },
  );

  it("rejects a filled honeypot and unknown fields", () => {
    expect(errorsFor({ honeypot: "http://spam.test" })).toHaveProperty(
      "honeypot",
    );
    expect(customRequestSchema.safeParse({ ...valid, price: 1 }).success).toBe(
      false,
    );
  });

  it("requires an idempotency key", () => {
    expect(errorsFor({ idempotencyKey: "x" })).toHaveProperty(
      "idempotencyKey",
    );
  });
});

describe("buildCustomRequestWhatsAppMessage", () => {
  it("includes the request but never the phone number or email", () => {
    const parsed = customRequestSchema.parse({
      ...valid,
      customerEmail: "ayesha@example.test",
      coloursSize: "Pink, 60 cm",
      neededBy: "2099-01-15",
      budget: "3000",
      notes: "Name: Zara",
    });
    const message = buildCustomRequestWhatsAppMessage(parsed);
    expect(message).toContain("Ayesha Khan");
    expect(message).toContain("Felt name banner for a nursery");
    expect(message).toContain("Quantity: 2");
    expect(message).toContain("Pink, 60 cm");
    expect(message).toContain("2099-01-15");
    expect(message).toMatch(/Budget: Rs\s?3,000/);
    expect(message).toContain("Name: Zara");
    expect(message).not.toContain("ayesha@example.test");
    expect(message).not.toMatch(/923001234567|0300/);
  });

  it("leaves out optional lines that were not filled in", () => {
    const message = buildCustomRequestWhatsAppMessage(
      customRequestSchema.parse(valid),
    );
    expect(message).not.toMatch(/Colours|Needed by|Budget|Notes/);
  });

  it("ends with the note to attach a photo in WhatsApp", () => {
    const message = buildCustomRequestWhatsAppMessage(
      customRequestSchema.parse(valid),
    );
    expect(message.endsWith("\n\nAttach your photo in WhatsApp before sending.")).toBe(true);
  });
});

describe("gift wrapping on a custom request", () => {
  it("is off by default and has no message", () => {
    const parsed = customRequestSchema.parse(valid);
    expect(parsed.giftWrap).toBe(false);
    expect(parsed.giftNote).toBe("");
  });

  it("accepts gift wrapping with a trimmed message of up to 200 characters", () => {
    const parsed = customRequestSchema.parse({
      ...valid,
      giftWrap: true,
      giftNote: "  Happy birthday Zara  ",
    });
    expect(parsed.giftWrap).toBe(true);
    expect(parsed.giftNote).toBe("Happy birthday Zara");
    expect(errorsFor({ giftNote: "x".repeat(200) })).toEqual({});
    expect(errorsFor({ giftNote: "x".repeat(201) })).toEqual({
      giftNote: "Gift message must be at most 200 characters.",
    });
  });

  it("puts gift wrapping and the message in the WhatsApp text", () => {
    const data = customRequestSchema.parse({
      ...valid,
      giftWrap: true,
      giftNote: "Love from Ammi",
    });
    const message = buildCustomRequestWhatsAppMessage(data, { giftWrapFee: 100 });
    expect(message).toMatch(/Gift wrapping: Yes, please \(Rs\s100\)/);
    expect(message).toContain("Gift message: Love from Ammi");
  });

  it("leaves the gift lines out when not chosen", () => {
    const message = buildCustomRequestWhatsAppMessage(customRequestSchema.parse(valid), {
      giftWrapFee: 100,
    });
    expect(message).not.toMatch(/Gift/);
  });
});
