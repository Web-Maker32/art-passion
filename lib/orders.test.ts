import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type CartItemFixture = {
  variantId: string;
  quantity: number;
  unitPrice: number;
  variant: {
    id: string;
    label: string;
    price: number;
    stock: number;
    product: {
      title: string;
      status: string;
      madeToOrder: boolean;
      leadTimeDays: number;
      customisable?: boolean;
      customisation?: unknown;
    };
  };
};

type CartFixture = {
  id: string;
  items: CartItemFixture[];
  customisedItems: Array<CartItemFixture & { choices: unknown }>;
};

type CreatedOrder = {
  idempotencyKey: string;
  orderNumber: string;
  subtotal: number;
  shipping: number;
  total: number;
  giftWrap: boolean;
  giftWrapFee: number;
  giftNote: string | null;
  customerEmail: string | null;
  postalCode: string | null;
  items: {
    create: Array<{
      variantId: string;
      madeToOrder: boolean;
      productTitle: string;
      variantLabel: string;
      unitPrice: number;
      quantity: number;
      leadTimeDays: number | null;
      customisation?: unknown;
    }>;
  };
};

type TransactionMock = {
  $queryRaw: (strings: TemplateStringsArray) => Promise<Array<{ value?: number }>>;
  cart: { findUnique: () => Promise<CartFixture | null> };
  order: {
    findUnique: (args: {
      where: { idempotencyKey: string };
    }) => Promise<{ orderNumber: string } | null>;
    create: (args: { data: CreatedOrder }) => Promise<CreatedOrder>;
  };
  variant: {
    updateMany: (args: {
      where: { id: string; stock: { gte: number } };
      data: { stock: { decrement: number } };
    }) => Promise<{ count: number }>;
  };
  cartItem: { deleteMany: () => Promise<{ count: number }> };
  customisedCartItem: { deleteMany: () => Promise<{ count: number }> };
};

const { database } = vi.hoisted(() => ({
  database: {
    orderRows: [] as CreatedOrder[],
    cart: null as CartFixture | null,
    variants: new Map<string, number>(),
    counter: 0,
    serial: Promise.resolve(),
  },
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    order: {
      findUnique: vi.fn(
        async ({ where }: { where: { idempotencyKey: string } }) =>
          database.orderRows.find(
            (row) => row.idempotencyKey === where.idempotencyKey,
          ) ?? null,
      ),
    },
    $transaction: vi.fn(
      async (work: (transaction: TransactionMock) => Promise<unknown>) => {
        const previous = database.serial;
        let release: () => void = () => undefined;
        database.serial = new Promise<void>((resolve) => {
          release = resolve;
        });
        await previous;

        const working = {
          orderRows: structuredClone(database.orderRows),
          cart: structuredClone(database.cart),
          variants: new Map(database.variants),
          counter: database.counter,
        };
        const transaction: TransactionMock = {
          $queryRaw: vi.fn(async (strings: TemplateStringsArray) => {
            if (strings.join(" ").includes('"OrderCounter"')) {
              working.counter += 1;
              return [{ value: working.counter }];
            }
            return [];
          }),
          cart: {
            findUnique: vi.fn(async () => working.cart),
          },
          order: {
            findUnique: vi.fn(
              async ({ where }: { where: { idempotencyKey: string } }) =>
                working.orderRows.find(
                  (row) => row.idempotencyKey === where.idempotencyKey,
                ) ?? null,
            ),
            create: vi.fn(async ({ data }: { data: CreatedOrder }) => {
              working.orderRows.push(data);
              return data;
            }),
          },
          variant: {
            updateMany: vi.fn(
              async ({
                where,
                data,
              }: {
                where: { id: string; stock: { gte: number } };
                data: { stock: { decrement: number } };
              }) => {
                const stock = working.variants.get(where.id) ?? 0;
                if (stock < where.stock.gte) return { count: 0 };
                working.variants.set(where.id, stock - data.stock.decrement);
                return { count: 1 };
              },
            ),
          },
          cartItem: {
            deleteMany: vi.fn(async () => {
              if (working.cart) working.cart.items = [];
              return { count: 1 };
            }),
          },
          customisedCartItem: {
            deleteMany: vi.fn(async () => {
              if (working.cart) working.cart.customisedItems = [];
              return { count: 1 };
            }),
          },
        };

        try {
          const result = await work(transaction);
          database.orderRows = working.orderRows;
          database.cart = working.cart;
          database.variants = working.variants;
          database.counter = working.counter;
          return result;
        } finally {
          release();
        }
      },
    ),
  },
}));

import {
  calculateOrderTotals,
  createOrderFromCart,
  getOrderYear,
} from "@/lib/orders";
import type { CheckoutFormData } from "@/lib/checkout-schema";

const checkoutData: CheckoutFormData = {
  fullName: "A Customer",
  mobileNumber: "+923001234567",
  email: "",
  deliveryAddress: "Street 1, House 2",
  city: "Lahore",
  province: "Punjab",
  postalCode: "",
  giftWrap: false,
  giftNote: "",
  orderNotes: "",
  termsAccepted: true,
  idempotencyKey: "cd984417-bdb2-4e04-8c5e-9ac9c949d6d1",
  honeypot: "",
};

function createCart({
  stock = 5,
  cartPrice = 1000,
  currentPrice = 1000,
  madeToOrder = false,
  status = "PUBLISHED",
}: {
  stock?: number;
  cartPrice?: number;
  currentPrice?: number;
  madeToOrder?: boolean;
  status?: string;
} = {}): CartFixture {
  return {
    id: "cart-1",
    customisedItems: [],
    items: [
      {
        variantId: "variant-1",
        quantity: 2,
        unitPrice: cartPrice,
        variant: {
          id: "variant-1",
          label: "Small",
          price: currentPrice,
          stock,
          product: {
            title: "Felt set",
            status,
            madeToOrder,
            leadTimeDays: 12,
          },
        },
      },
    ],
  };
}

describe("order totals", () => {
  it("uses the current unit price rather than the cart snapshot", () => {
    expect(
      calculateOrderTotals([{ unitPrice: 1500, quantity: 2 }]),
    ).toEqual({ subtotal: 3000, shipping: 350, giftWrapFee: 0, total: 3350 });
  });

  it("adds the gift wrap fee once per order when chosen", () => {
    expect(
      calculateOrderTotals(
        [
          { unitPrice: 1500, quantity: 2 },
          { unitPrice: 400, quantity: 3 },
        ],
        { giftWrap: true, giftWrapFee: 100 },
      ),
    ).toEqual({ subtotal: 4200, shipping: 350, giftWrapFee: 100, total: 4650 });
  });

  it("charges nothing for gift wrapping when it is not chosen", () => {
    expect(
      calculateOrderTotals([{ unitPrice: 1500, quantity: 2 }], {
        giftWrap: false,
        giftWrapFee: 100,
      }),
    ).toEqual({ subtotal: 3000, shipping: 350, giftWrapFee: 0, total: 3350 });
  });

  it("judges free delivery on the product subtotal only", () => {
    // 4,950 + 100 wrap would pass the 5,000 threshold if the fee counted.
    expect(
      calculateOrderTotals([{ unitPrice: 4950, quantity: 1 }], {
        giftWrap: true,
        giftWrapFee: 100,
      }),
    ).toEqual({ subtotal: 4950, shipping: 350, giftWrapFee: 100, total: 5400 });
    expect(
      calculateOrderTotals([{ unitPrice: 5000, quantity: 1 }], {
        giftWrap: true,
        giftWrapFee: 100,
      }),
    ).toEqual({ subtotal: 5000, shipping: 0, giftWrapFee: 100, total: 5100 });
  });

  it.each([1.5, -100, Number.NaN])(
    "refuses a gift wrap fee that is not whole rupees (%s)",
    (fee) => {
      expect(() =>
        calculateOrderTotals([{ unitPrice: 1000, quantity: 1 }], {
          giftWrap: true,
          giftWrapFee: fee,
        }),
      ).toThrow(RangeError);
    },
  );
});

describe("order numbers", () => {
  it("uses the Pakistan calendar year", () => {
    expect(getOrderYear(new Date("2026-12-31T18:59:59.000Z"))).toBe(2026);
    expect(getOrderYear(new Date("2026-12-31T20:00:00.000Z"))).toBe(2027);
  });
});

describe("order creation", () => {
  beforeEach(() => {
    database.orderRows = [];
    database.cart = createCart();
    database.variants = new Map([["variant-1", 5]]);
    database.counter = 0;
    database.serial = Promise.resolve();
  });

  it("creates the order at current database prices and stores null optional fields", async () => {
    database.cart = createCart({ cartPrice: 1000, currentPrice: 1500 });

    const result = await createOrderFromCart(checkoutData, "cart-1");

    expect(result.status).toBe("created");
    const order = database.orderRows[0];
    expect(order).toBeDefined();
    expect(order?.orderNumber).toBe(`AP-${getOrderYear()}-0001`);
    expect(order?.subtotal).toBe(3000);
    expect(order?.shipping).toBe(350);
    expect(order?.total).toBe(3350);
    expect(order?.customerEmail).toBeNull();
    expect(order?.postalCode).toBeNull();
    expect(order?.items.create[0]?.unitPrice).toBe(1500);
    expect(order?.giftWrap).toBe(false);
    expect(order?.giftWrapFee).toBe(0);
  });

  it("stores the server's gift wrap fee and adds it to the total", async () => {
    database.cart = createCart({ currentPrice: 1500 });

    const result = await createOrderFromCart(
      { ...checkoutData, giftWrap: true, giftNote: "Happy birthday <3" },
      "cart-1",
    );

    expect(result.status).toBe("created");
    const order = database.orderRows[0];
    expect(order?.giftWrap).toBe(true);
    // From GIFT_WRAP_FEE's default, never from the browser.
    expect(order?.giftWrapFee).toBe(100);
    expect(order?.total).toBe(3000 + 350 + 100);
    expect(order?.giftNote).toBe("Happy birthday <3");
  });

  it("recalculates delivery and total from the live cart after an item was removed", async () => {
    // The buyer saw two Rs 2,500 items (Rs 5,000, free delivery). One item
    // was removed before checkout, so the server must charge delivery again
    // from the live cart — never from anything the client saw or sent.
    const remaining = createCart({ stock: 5 });
    remaining.items[0]!.quantity = 1;
    remaining.items[0]!.unitPrice = 2500;
    remaining.items[0]!.variant.price = 2500;
    database.cart = remaining;
    database.variants = new Map([["variant-1", 5]]);

    const result = await createOrderFromCart(checkoutData, "cart-1");

    expect(result.status).toBe("created");
    const order = database.orderRows[0];
    expect(order?.subtotal).toBe(2500);
    expect(order?.shipping).toBe(350);
    expect(order?.total).toBe(2850);
    expect(order?.items.create).toHaveLength(1);
    expect(database.variants.get("variant-1")).toBe(4);
  });

  it("creates no order and changes no stock when the atomic decrement fails", async () => {
    database.cart = createCart({ stock: 5 });
    database.variants = new Map([["variant-1", 1]]);

    const result = await createOrderFromCart(checkoutData, "cart-1");

    expect(result).toEqual({ status: "rejected", reason: "stock" });
    expect(database.orderRows).toHaveLength(0);
    expect(database.variants.get("variant-1")).toBe(1);
    expect(database.counter).toBe(0);
  });

  it("lets only one buyer take the last item and keeps the loser's cart", async () => {
    const lastItemCart = createCart({ stock: 1 });
    lastItemCart.items[0]!.quantity = 1;
    database.cart = lastItemCart;
    database.variants = new Map([["variant-1", 1]]);

    const first = await createOrderFromCart(checkoutData, "cart-1");
    expect(first.status).toBe("created");
    expect(database.variants.get("variant-1")).toBe(0);

    // A second buyer with their own cart and checkout key wants the same item.
    // Their cart snapshot still shows stock 1; the real stock is already 0,
    // so only the atomic decrement can catch the race.
    const secondCart = createCart({ stock: 1 });
    secondCart.id = "cart-2";
    secondCart.items[0]!.quantity = 1;
    database.cart = secondCart;

    const second = await createOrderFromCart(
      { ...checkoutData, idempotencyKey: "b7e2f3a4-5c6d-4e8f-9a0b-1c2d3e4f5a6b" },
      "cart-2",
    );

    expect(second).toEqual({ status: "rejected", reason: "stock" });
    expect(database.orderRows).toHaveLength(1);
    expect(database.variants.get("variant-1")).toBe(0);
    // The rejected buyer's cart is untouched so they can review it.
    expect(database.cart?.items).toHaveLength(1);
  });

  it("rejects a hidden product without creating an order", async () => {
    database.cart = createCart({ status: "HIDDEN" });

    const result = await createOrderFromCart(checkoutData, "cart-1");

    expect(result).toEqual({ status: "rejected", reason: "review" });
    expect(database.orderRows).toHaveLength(0);
    expect(database.variants.get("variant-1")).toBe(5);
  });

  it("rejects an empty cart", async () => {
    database.cart = { id: "cart-1", items: [], customisedItems: [] };

    const result = await createOrderFromCart(checkoutData, "cart-1");

    expect(result).toEqual({ status: "rejected", reason: "empty" });
    expect(database.orderRows).toHaveLength(0);
  });

  it("serializes parallel submissions with the same key into one order and a duplicate", async () => {
    const [first, second] = await Promise.all([
      createOrderFromCart(checkoutData, "cart-1"),
      createOrderFromCart(checkoutData, "cart-1"),
    ]);

    expect(database.orderRows).toHaveLength(1);
    expect([first.status, second.status].sort()).toEqual([
      "created",
      "duplicate",
    ]);
    const created = first.status === "created" ? first : second;
    const duplicate = first.status === "duplicate" ? first : second;
    expect(duplicate.status).toBe("duplicate");
    if (created.status === "created" && duplicate.status === "duplicate") {
      expect(duplicate.orderNumber).toBe(created.orderNumber);
    }
    expect(database.variants.get("variant-1")).toBe(3);
  });

  it("returns the first order for a repeated key after the cart was cleared", async () => {
    const first = await createOrderFromCart(checkoutData, "cart-1");
    expect(first.status).toBe("created");
    database.cart = null;

    const second = await createOrderFromCart(checkoutData, "cart-1");

    expect(second).toEqual({
      status: "duplicate",
      orderNumber: first.status === "created" ? first.orderNumber : "",
    });
    expect(database.orderRows).toHaveLength(1);
    expect(database.variants.get("variant-1")).toBe(3);
  });

  it("does not touch stock for made-to-order items and snapshots lead time", async () => {
    database.cart = createCart({ stock: 0, madeToOrder: true });
    database.variants = new Map([["variant-1", 0]]);

    const result = await createOrderFromCart(
      {
        ...checkoutData,
        idempotencyKey: "a3d908e8-6cb2-42f3-91f3-8014545d8c32",
      },
      "cart-1",
    );

    expect(result.status).toBe("created");
    expect(database.variants.get("variant-1")).toBe(0);
    expect(database.orderRows[0]?.items.create[0]?.leadTimeDays).toBe(12);
    expect(database.orderRows[0]?.items.create[0]?.madeToOrder).toBe(true);
    expect(database.orderRows[0]?.items.create[0]?.variantId).toBe("variant-1");
  });
});

describe("order creation with customised items", () => {
  const setup = {
    colours: ["Red"],
    items: [{ name: "Bag", removable: true, swaps: ["Box"] }],
    extras: [
      { name: "Card", price: 150 },
      { name: "Ribbon", price: 50 },
    ],
    noteLabel: "Name to add",
  };
  const choices = {
    colour: "Red",
    items: [{ name: "Bag", swap: "Box" }],
    extras: ["Card", "Ribbon"],
    note: "Ali",
  };

  function customisedLine({
    quantity = 1,
    price = 1000,
    chosen = choices,
  }: { quantity?: number; price?: number; chosen?: unknown } = {}) {
    const [line] = createCart({ currentPrice: price }).items;
    Object.assign(line!.variant.product, {
      customisable: true,
      customisation: setup,
    });
    // A wrong saved price: it must never be charged.
    return { ...line!, quantity, unitPrice: 1, choices: chosen };
  }

  beforeEach(() => {
    database.orderRows = [];
    database.cart = { id: "cart-1", items: [], customisedItems: [] };
    database.variants = new Map([["variant-1", 5]]);
    database.counter = 0;
    database.serial = Promise.resolve();
  });

  it("charges database prices and keeps a copy of the choices", async () => {
    database.cart!.customisedItems = [customisedLine({ quantity: 2 })];

    const result = await createOrderFromCart(checkoutData, "cart-1");

    expect(result.status).toBe("created");
    const order = database.orderRows[0]!;
    expect(order.subtotal).toBe(2 * (1000 + 150 + 50));
    expect(order.total).toBe(2400 + 350);
    expect(order.items.create).toHaveLength(1);
    expect(order.items.create[0]).toMatchObject({
      unitPrice: 1200,
      quantity: 2,
      customisation: {
        basePrice: 1000,
        colour: "Red",
        items: [{ name: "Bag", swap: "Box" }],
        extras: [
          { name: "Card", price: 150 },
          { name: "Ribbon", price: 50 },
        ],
        note: { label: "Name to add", text: "Ali" },
      },
    });
    expect(database.variants.get("variant-1")).toBe(3);
  });

  it("stores no customisation on a standard item and clears both kinds of line", async () => {
    database.cart!.items = createCart().items;
    database.cart!.customisedItems = [customisedLine()];

    const result = await createOrderFromCart(checkoutData, "cart-1");

    expect(result.status).toBe("created");
    const [standard, customised] = database.orderRows[0]!.items.create;
    expect(standard).not.toHaveProperty("customisation");
    expect(standard?.unitPrice).toBe(1000);
    expect(customised?.customisation).toBeDefined();
    expect(database.orderRows[0]?.subtotal).toBe(2 * 1000 + 1200);
    expect(database.variants.get("variant-1")).toBe(2);
    expect(database.cart).toMatchObject({ items: [], customisedItems: [] });
  });

  it.each([
    ["an option that is gone", { ...choices, extras: ["Gold leaf"] }],
    ["choices that cannot be read", null],
  ])("sends the customer back to review %s", async (_name, chosen) => {
    database.cart!.customisedItems = [customisedLine({ chosen })];

    expect(await createOrderFromCart(checkoutData, "cart-1")).toEqual({
      status: "rejected",
      reason: "review",
    });
    expect(database.orderRows).toHaveLength(0);
    expect(database.variants.get("variant-1")).toBe(5);
    expect(database.cart?.customisedItems).toHaveLength(1);
  });

  it("sends the customer back to review when customising was switched off", async () => {
    const line = customisedLine();
    line.variant.product.customisable = false;
    database.cart!.customisedItems = [line];

    expect(await createOrderFromCart(checkoutData, "cart-1")).toEqual({
      status: "rejected",
      reason: "review",
    });
    expect(database.orderRows).toHaveLength(0);
  });

  it("rejects two lines that together need more than the stock", async () => {
    // Each line alone fits the stock of 5.
    database.cart!.customisedItems = [
      customisedLine({ quantity: 3 }),
      customisedLine({ quantity: 3, chosen: { ...choices, note: "Sara" } }),
    ];

    expect(await createOrderFromCart(checkoutData, "cart-1")).toEqual({
      status: "rejected",
      reason: "review",
    });
    expect(database.orderRows).toHaveLength(0);
    expect(database.variants.get("variant-1")).toBe(5);
  });

  it("counts extras towards free delivery", async () => {
    // Rs 4,800 without the extras would still pay for delivery.
    database.cart!.customisedItems = [
      customisedLine({ price: 2400, quantity: 2 }),
    ];

    await createOrderFromCart(checkoutData, "cart-1");

    expect(database.orderRows[0]).toMatchObject({
      subtotal: 5200,
      shipping: 0,
      total: 5200,
    });
  });
});
