import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ io: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/lib/db", () => ({ prisma: { order: { findUnique: vi.fn() } } }));
import { prisma } from "@/lib/db";
import { findTrackedOrder } from "@/lib/track-order";
import { trackOrderSchema } from "@/lib/track-order-schema";

const input = { orderNumber: "AP-2026-0001", phone: "03001234567" };
const record = {
  orderNumber: input.orderNumber,
  customerPhone: "+923001234567",
  status: "PAID",
  total: 1800,
  giftWrap: false,
  giftWrapFee: 0,
  giftNote: "Private gift message",
  courierName: null,
  trackingNumber: null,
  createdAt: new Date("2026-11-10T20:00:00Z"),
  paidAt: new Date("2026-11-11T00:00:00Z"),
  shippedAt: null,
  deliveredAt: null,
  cancelledAt: null,
  items: [
    {
      productTitle: "Felt set",
      variantLabel: "Blue",
      quantity: 2,
      id: "private-item",
    },
  ],
  events: [],
  id: "private-order",
  customerEmail: "private@example.test",
  addressLine1: "Private address",
  accessTokenHash: "must-not-return",
  paymentReference: "must-not-return",
  paymentNote: "must-not-return",
};

beforeEach(() => vi.clearAllMocks());

describe("tracking validation and lookup", () => {
  it.each([
    "03001234567",
    "+923001234567",
    "923001234567",
    "0300-1234567",
    "+92 (300) 1234567",
  ])("normalizes %s to digits only", (phone) => {
    expect(trackOrderSchema.parse({ ...input, phone }).phone).toBe(
      "923001234567",
    );
  });
  it.each([
    { ...input, phone: "" },
    { phone: input.phone },
    { ...input, phone: "3".repeat(33) },
    { ...input, orderNumber: "X".repeat(33) },
  ])("requires bounded valid fields", async (invalid) => {
    expect(await findTrackedOrder(invalid)).toBeNull();
    expect(prisma.order.findUnique).not.toHaveBeenCalled();
  });
  it("requires both order number and phone to match", async () => {
    vi.mocked(prisma.order.findUnique).mockResolvedValue(record as never);
    expect(
      await findTrackedOrder({ ...input, phone: "03009999999" }),
    ).toBeNull();
    expect(await findTrackedOrder(input)).toMatchObject({
      orderNumber: input.orderNumber,
      total: 1800,
    });
    expect(prisma.order.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { orderNumber: input.orderNumber } }),
    );
    vi.mocked(prisma.order.findUnique).mockResolvedValue(null);
    expect(
      await findTrackedOrder({ ...input, orderNumber: "AP-2026-9999" }),
    ).toBeNull();
  });
  it("shows the gift wrap fee but never the gift message", async () => {
    vi.mocked(prisma.order.findUnique).mockResolvedValue({
      ...record,
      total: 1900,
      giftWrap: true,
      giftWrapFee: 100,
    } as never);
    const order = await findTrackedOrder(input);
    expect(order?.giftWrapFee).toBe(100);
    expect(order?.total).toBe(1900);
    expect(JSON.stringify(order)).not.toContain("Private gift message");
    const query = vi.mocked(prisma.order.findUnique).mock.calls.at(-1)?.[0] as {
      select: Record<string, unknown>;
    };
    expect(query.select).not.toHaveProperty("giftNote");
  });
  it("reports no gift wrap fee for older orders", async () => {
    vi.mocked(prisma.order.findUnique).mockResolvedValue(record as never);
    expect((await findTrackedOrder(input))?.giftWrapFee).toBe(0);
  });
  it("returns only public fields, including only available timestamps", async () => {
    vi.mocked(prisma.order.findUnique).mockResolvedValue(record as never);
    const order = await findTrackedOrder(input);
    expect(Object.keys(order!).sort()).toEqual(
      [
        "orderNumber",
        "status",
        "total",
        "giftWrapFee",
        "courierName",
        "trackingNumber",
        "timestamps",
        "items",
      ].sort(),
    );
    expect(order?.items).toEqual([
      {
        productTitle: "Felt set",
        variantLabel: "Blue",
        quantity: 2,
        customisation: [],
      },
    ]);
    expect(order?.timestamps.map((entry) => entry.status)).toEqual([
      "PENDING",
      "PAID",
    ]);
    expect(JSON.stringify(order)).not.toMatch(
      /private|must-not-return|923001234567/,
    );
    const query = vi.mocked(prisma.order.findUnique).mock.calls[0][0];
    expect(query?.select).not.toHaveProperty("accessTokenHash");
    expect(query?.select).not.toHaveProperty("id");
  });
  it("shows the choices but never the words of a personal note", async () => {
    vi.mocked(prisma.order.findUnique).mockResolvedValue({
      ...record,
      items: [
        {
          ...record.items[0],
          customisation: {
            basePrice: 1000,
            colour: "Red",
            items: [],
            extras: [],
            note: { label: "Name to add", text: "Secret Ayesha" },
          },
        },
      ],
    } as never);
    const order = await findTrackedOrder(input);
    expect(order?.items[0]?.customisation).toEqual([
      { label: "Colour", value: "Red" },
      { label: "Personal note", value: "Added" },
    ]);
    expect(JSON.stringify(order)).not.toContain("Secret Ayesha");
  });
  it("uses normalized legacy stored phones", async () => {
    vi.mocked(prisma.order.findUnique).mockResolvedValue({
      ...record,
      customerPhone: "0300-1234567",
    } as never);
    expect(await findTrackedOrder(input)).not.toBeNull();
  });
});
