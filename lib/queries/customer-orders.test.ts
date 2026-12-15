import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ io: vi.fn(async () => {}) }));

const { db, currentMock } = vi.hoisted(() => ({
  db: {
    order: { findMany: vi.fn(), findFirst: vi.fn() },
    variant: { findMany: vi.fn() },
  },
  currentMock: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ prisma: db }));
vi.mock("@/lib/customer-auth", () => ({ getCurrentCustomer: currentMock }));

import { getMyOrder, getMyOrders } from "@/lib/queries/customer-orders";

const baseOrder = {
  orderNumber: "AP-2026-0010",
  createdAt: new Date("2026-12-08T10:00:00Z"),
  status: "PAID",
  subtotal: 1800,
  shipping: 350,
  giftWrap: false,
  giftWrapFee: 0,
  total: 2150,
  customerName: "Ayesha",
  addressLine1: "House 12",
  addressLine2: null,
  city: "Islamabad",
  province: "ICT",
  postalCode: null,
  country: "Pakistan",
  giftNote: null,
  courierName: null,
  trackingNumber: null,
  paymentReportedAt: null,
  paidAt: new Date("2026-12-08T12:00:00Z"),
  shippedAt: null,
  deliveredAt: null,
  cancelledAt: null,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("customer order queries", () => {
  it("returns nothing and never queries orders when logged out", async () => {
    currentMock.mockResolvedValue(null);
    expect(await getMyOrders()).toEqual([]);
    expect(await getMyOrder("AP-2026-0010")).toBeNull();
    expect(db.order.findMany).not.toHaveBeenCalled();
    expect(db.order.findFirst).not.toHaveBeenCalled();
  });

  it("lists only the logged-in customer's orders, newest first", async () => {
    currentMock.mockResolvedValue({ id: "cust_1" });
    db.order.findMany.mockResolvedValue([
      {
        orderNumber: "AP-2026-0010",
        createdAt: baseOrder.createdAt,
        status: "PAID",
        total: 2150,
        items: [
          { productTitle: "Felt Book", quantity: 2 },
          { productTitle: "Gift Set", quantity: 1 },
        ],
      },
    ]);

    const orders = await getMyOrders();

    expect(db.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { customerId: "cust_1" },
        orderBy: { createdAt: "desc" },
      }),
    );
    expect(orders).toEqual([
      expect.objectContaining({ itemCount: 3, firstItemTitle: "Felt Book", total: 2150 }),
    ]);
  });

  it("looks an order up by number AND the logged-in customer", async () => {
    currentMock.mockResolvedValue({ id: "cust_1" });
    db.order.findFirst.mockResolvedValue(null);

    // Another customer's order is simply not found.
    expect(await getMyOrder("AP-2026-0099")).toBeNull();
    expect(db.order.findFirst).toHaveBeenCalledWith({
      where: { orderNumber: "AP-2026-0099", customerId: "cust_1" },
      include: { items: true },
    });
  });

  it("adds the product picture when the variant still exists", async () => {
    currentMock.mockResolvedValue({ id: "cust_1" });
    db.order.findFirst.mockResolvedValue({
      ...baseOrder,
      items: [
        { id: "i1", variantId: "v1", productTitle: "Felt Book", variantLabel: "Blue", quantity: 1, unitPrice: 1800, leadTimeDays: null },
        { id: "i2", variantId: null, productTitle: "Old item", variantLabel: "One size", quantity: 1, unitPrice: 500, leadTimeDays: null },
      ],
    });
    db.variant.findMany.mockResolvedValue([
      {
        id: "v1",
        product: {
          slug: "felt-book",
          status: "PUBLISHED",
          images: [{ url: "https://res.cloudinary.com/x/felt.jpg", alt: "Felt book" }],
        },
      },
    ]);

    const order = await getMyOrder("AP-2026-0010");

    expect(order?.items[0]).toMatchObject({
      imageUrl: "https://res.cloudinary.com/x/felt.jpg",
      imageAlt: "Felt book",
      productSlug: "felt-book",
    });
    expect(order?.items[1]).toMatchObject({ imageUrl: null, imageAlt: "Old item", productSlug: null });
  });
});
