import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ io: vi.fn(async () => undefined) }));

type Row = {
  id: string;
  cartId: string;
  variantId: string;
  quantity: number;
  unitPrice: number;
  choicesKey?: string;
  choices?: unknown;
};
type Where = Record<string, unknown>;

const { database, jar, client } = vi.hoisted(() => {
  const jar = new Map<string, string>();
  const database = {
    carts: [] as Array<{ id: string; token: string }>,
    standard: [] as Row[],
    customised: [] as Row[],
    variants: new Map<
      string,
      {
        id: string;
        label: string;
        price: number;
        stock: number;
        product: Record<string, unknown>;
      }
    >(),
    nextId: 1,
  };

  const matches = (row: Row, where: Where) =>
    Object.entries(where).every(
      ([key, value]) => row[key as keyof Row] === value,
    );
  // Compound unique keys arrive as { cartId_variantId: { cartId, variantId } }.
  const uniqueFields = (where: Where) => Object.values(where)[0] as Where;
  const withVariant = (row: Row) => ({
    ...row,
    variant: database.variants.get(row.variantId)!,
  });

  function table(name: "standard" | "customised") {
    const find = (where: Where) =>
      database[name].find((row) => matches(row, where));
    return {
      findUnique: async ({ where }: { where: Where }) =>
        find(uniqueFields(where)) ?? null,
      findFirst: async ({ where }: { where: Where }) => {
        const row = find(where);
        return row ? withVariant(row) : null;
      },
      aggregate: async ({ where }: { where: Where }) => {
        const rows = database[name].filter((row) => matches(row, where));
        return {
          _sum: {
            quantity: rows.length
              ? rows.reduce((sum, row) => sum + row.quantity, 0)
              : null,
          },
        };
      },
      count: async ({ where }: { where: Where }) =>
        database[name].filter((row) => matches(row, where)).length,
      upsert: async ({
        where,
        update,
        create,
      }: {
        where: Where;
        update: Partial<Row>;
        create: Omit<Row, "id">;
      }) => {
        const row = find(uniqueFields(where));
        if (row) return Object.assign(row, update);
        const added = { ...create, id: `line-${database.nextId++}` };
        database[name].push(added);
        return added;
      },
      update: async ({ where, data }: { where: Where; data: Partial<Row> }) =>
        Object.assign(find(where)!, data),
      deleteMany: async ({ where }: { where: Where }) => {
        const before = database[name].length;
        database[name] = database[name].filter((row) => !matches(row, where));
        return { count: before - database[name].length };
      },
    };
  }

  const client = {
    $queryRaw: async () => [],
    variant: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        database.variants.get(where.id) ?? null,
    },
    cart: {
      findUnique: async ({ where }: { where: { token: string } }) => {
        const cart = database.carts.find(({ token }) => token === where.token);
        if (!cart) return null;
        const own = (row: Row) => row.cartId === cart.id;
        return {
          ...cart,
          items: database.standard.filter(own).map(withVariant),
          customisedItems: database.customised.filter(own).map(withVariant),
        };
      },
      upsert: async ({ where }: { where: { token: string } }) => {
        const found = database.carts.find(({ token }) => token === where.token);
        if (found) return found;
        const cart = { id: `cart-${database.nextId++}`, token: where.token };
        database.carts.push(cart);
        return cart;
      },
    },
    cartItem: table("standard"),
    customisedCartItem: table("customised"),
  };
  return { database, jar, client };
});

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      jar.has(name) ? { value: jar.get(name) } : undefined,
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
}));
vi.mock("@/lib/db", () => ({
  prisma: {
    ...client,
    $transaction: async (work: (tx: typeof client) => Promise<unknown>) =>
      work(client),
  },
}));

import {
  addItem,
  clearCart,
  MAX_CUSTOMISED_LINES,
  removeItem,
  updateItem,
  customisationKey,
} from "@/lib/cart";
import {
  emptyCustomisationChoices,
  type CustomisationChoices,
} from "@/lib/customisation";

const setup = {
  colours: ["Red", "Blue"],
  items: [
    { name: "Bag", removable: true, swaps: ["Box"] },
    { name: "Thread", removable: true, swaps: [] },
  ],
  extras: [
    { name: "Card", price: 150 },
    { name: "Ribbon", price: 50 },
  ],
  noteLabel: "Name to add",
};

const pick = (
  overrides: Partial<CustomisationChoices> = {},
): CustomisationChoices => ({ ...emptyCustomisationChoices(), ...overrides });
const red = pick({ colour: "Red" });
const blue = pick({ colour: "Blue" });

function setVariant(stock: number, product: Record<string, unknown> = {}) {
  database.variants.set("variant-1", {
    id: "variant-1",
    label: "Small",
    price: 1000,
    stock,
    product: {
      title: "Felt set",
      slug: "felt-set",
      status: "PUBLISHED",
      madeToOrder: false,
      customisable: true,
      customisation: setup,
      images: [],
      ...product,
    },
  });
}

beforeEach(() => {
  jar.clear();
  database.carts = [];
  database.standard = [];
  database.customised = [];
  database.nextId = 1;
  setVariant(10);
});

describe("adding customised items", () => {
  it("increases one line when the same choices come in a different order", async () => {
    await addItem(
      "variant-1",
      1,
      pick({
        items: [
          { name: "Bag", swap: "Box" },
          { name: "Thread", swap: null },
        ],
        extras: ["Card", "Ribbon"],
        note: "Ali",
      }),
    );
    const result = await addItem(
      "variant-1",
      2,
      pick({
        items: [
          { name: "Thread", swap: null },
          { name: "Bag", swap: "Box" },
        ],
        extras: ["Ribbon", "Card"],
        note: "Ali",
      }),
    );

    expect(result.ok).toBe(true);
    expect(database.customised).toHaveLength(1);
    expect(database.customised[0]).toMatchObject({
      quantity: 3,
      unitPrice: 1200,
    });
    expect(result.cart.subtotal).toBe(3600);
  });

  it("makes separate lines for different choices", async () => {
    await addItem("variant-1", 1, red);
    await addItem("variant-1", 1, blue);
    await addItem("variant-1", 1, pick({ colour: "Red", note: "Ali" }));
    await addItem("variant-1", 1, pick({ colour: "Red", note: "Sara" }));
    expect(database.customised.map(({ quantity }) => quantity)).toEqual([
      1, 1, 1, 1,
    ]);
  });

  it("keeps the standard product apart from a customised one", async () => {
    await addItem("variant-1", 1);
    await addItem("variant-1", 2, pick({ extras: ["Card"] }));
    const { cart } = await addItem("variant-1", 1);

    expect(database.standard).toMatchObject([{ quantity: 2, unitPrice: 1000 }]);
    expect(database.customised).toMatchObject([
      { quantity: 2, unitPrice: 1150 },
    ]);
    expect(cart.subtotal).toBe(2 * 1000 + 2 * 1150);
  });

  it("buys the standard product when nothing was chosen", async () => {
    await addItem("variant-1", 1);
    const result = await addItem("variant-1", 1, emptyCustomisationChoices());
    expect(result.ok).toBe(true);
    expect(database.standard).toMatchObject([{ quantity: 2 }]);
    expect(database.customised).toEqual([]);
  });

  it("shares one stock between all lines of a variant", async () => {
    setVariant(3);
    await addItem("variant-1", 1);
    const clamped = await addItem("variant-1", 5, red);
    expect(clamped.message).toBe(
      "Quantity adjusted to 2 based on available stock.",
    );
    expect(database.customised[0].quantity).toBe(2);

    const refused = await addItem("variant-1", 1, blue);
    expect(refused).toMatchObject({
      ok: false,
      message: "Only 3 in stock, and your cart already has 3.",
    });
    expect(database.customised).toHaveLength(1);
  });

  it.each([
    ["an unknown extra", pick({ extras: ["Gold leaf"] })],
    ["an unknown colour", pick({ colour: "Green" })],
    [
      "a swap that is not offered",
      pick({ items: [{ name: "Thread", swap: "Box" }] }),
    ],
  ])("refuses %s", async (_name, choices) => {
    const result = await addItem("variant-1", 1, choices);
    expect(result.ok).toBe(false);
    expect(result.message).toContain("options have changed");
    expect(database.customised).toEqual([]);
    expect(database.standard).toEqual([]);
  });

  it("refuses choices when customising is switched off", async () => {
    setVariant(10, { customisable: false });
    expect((await addItem("variant-1", 1, red)).ok).toBe(false);
    expect(database.customised).toEqual([]);
    expect((await addItem("variant-1", 1)).ok).toBe(true);
  });

  it("limits how many customised lines one cart can hold", async () => {
    setVariant(0, { madeToOrder: true });
    for (let line = 1; line <= MAX_CUSTOMISED_LINES; line += 1) {
      await addItem("variant-1", 1, pick({ note: `Name ${line}` }));
    }
    expect(database.customised).toHaveLength(MAX_CUSTOMISED_LINES);

    const refused = await addItem("variant-1", 1, pick({ note: "One more" }));
    expect(refused.ok).toBe(false);
    expect(refused.message).toContain(`up to ${MAX_CUSTOMISED_LINES}`);
    expect(database.customised).toHaveLength(MAX_CUSTOMISED_LINES);

    // A line that is already there can still grow.
    const more = await addItem("variant-1", 1, pick({ note: "Name 1" }));
    expect(more.ok).toBe(true);
    expect(database.customised[0].quantity).toBe(2);
  });
});

describe("changing customised items", () => {
  it("limits a line by the stock its other lines leave", async () => {
    setVariant(5);
    await addItem("variant-1", 2, red);
    await addItem("variant-1", 1, blue);
    const result = await updateItem(database.customised[1].id, 5);
    expect(result.message).toContain("Quantity adjusted to 3");
    expect(database.customised.map(({ quantity }) => quantity)).toEqual([2, 3]);
  });

  it("saves the current price of the extras, not the old one", async () => {
    await addItem("variant-1", 1, pick({ extras: ["Card"] }));
    setVariant(10, {
      customisation: { ...setup, extras: [{ name: "Card", price: 300 }] },
    });
    await updateItem(database.customised[0].id, 2);
    expect(database.customised[0]).toMatchObject({
      quantity: 2,
      unitPrice: 1300,
    });
  });

  it("can still reduce a line after the stock dropped", async () => {
    setVariant(5);
    await addItem("variant-1", 3, red);
    await addItem("variant-1", 2, blue);
    setVariant(1);
    const result = await updateItem(database.customised[0].id, 1);
    expect(result.ok).toBe(true);
    expect(database.customised.map(({ quantity }) => quantity)).toEqual([1, 2]);
  });

  it("will not change a line whose options are gone, but removes it", async () => {
    await addItem("variant-1", 2, red);
    setVariant(10, { customisation: { ...setup, colours: ["Blue"] } });
    const { id } = database.customised[0];

    expect((await updateItem(id, 1)).ok).toBe(false);
    expect(database.customised[0].quantity).toBe(2);
    expect((await updateItem(id, 0)).ok).toBe(true);
    expect(database.customised).toEqual([]);
  });

  it("cannot change or remove another cart's line", async () => {
    await addItem("variant-1", 2, red);
    const theirs = database.customised[0];
    jar.clear();
    await addItem("variant-1", 1, blue);
    expect(database.carts).toHaveLength(2);

    expect((await removeItem(theirs.id)).ok).toBe(false);
    expect((await updateItem(theirs.id, 0)).ok).toBe(false);
    expect((await updateItem(theirs.id, 5)).ok).toBe(false);
    expect(theirs.quantity).toBe(2);

    await clearCart();
    expect(database.customised).toEqual([theirs]);
  });

  it("removes one line and clears both kinds", async () => {
    await addItem("variant-1", 1);
    await addItem("variant-1", 1, red);
    await addItem("variant-1", 1, blue);
    expect((await removeItem(database.customised[0].id)).ok).toBe(true);
    expect(database.customised).toHaveLength(1);
    expect(database.standard).toHaveLength(1);

    const { cart } = await clearCart();
    expect(cart.items).toEqual([]);
    expect(database.customised).toEqual([]);
    expect(database.standard).toEqual([]);
  });
});

describe("customisationKey", () => {
  it("does not depend on the order of the product's options", () => {
    const items = [
      { name: "Bag", swap: "Box" },
      { name: "Thread", swap: null },
    ];
    const extras = ["Card", "Ribbon"];
    expect(customisationKey(pick({ items, extras }))).toBe(
      customisationKey(
        pick({ items: [...items].reverse(), extras: [...extras].reverse() }),
      ),
    );
    expect(customisationKey(pick({ extras: ["Card"] }))).not.toBe(
      customisationKey(pick({ extras })),
    );
  });
});
