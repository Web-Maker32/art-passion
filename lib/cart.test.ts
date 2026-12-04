import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { events, cookieValue } = vi.hoisted(() => ({
  events: [] as string[],
  cookieValue: { current: undefined as string | undefined },
}));

vi.mock("next/cache", () => ({
  io: vi.fn(async () => {
    events.push("io");
  }),
}));
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: () =>
      cookieValue.current === undefined
        ? undefined
        : { value: cookieValue.current },
  })),
}));
vi.mock("@/lib/db", () => ({
  prisma: {
    cart: {
      findUnique: vi.fn(async () => {
        events.push("query");
        return null;
      }),
    },
  },
}));

import { createHmac, randomUUID } from "node:crypto";
import { getCart } from "@/lib/cart";

function signedCartCookie(): string {
  // Mirrors lib/cart.ts: "<token>.<hmac>" with CART_COOKIE_SECRET.
  const token = randomUUID();
  const signature = createHmac("sha256", process.env.CART_COOKIE_SECRET!)
    .update(token)
    .digest("hex");
  return `${token}.${signature}`;
}

beforeEach(() => {
  events.length = 0;
  cookieValue.current = undefined;
});

describe("getCart", () => {
  it("does not touch the database without a cart cookie", async () => {
    const cart = await getCart();
    expect(cart.items).toEqual([]);
    expect(events).toEqual([]);
  });

  it("does not touch the database for a forged cookie", async () => {
    cookieValue.current = `${randomUUID()}.forged`;
    await getCart();
    expect(events).not.toContain("query");
  });

  it("waits for request time before opening a database connection", async () => {
    cookieValue.current = signedCartCookie();
    await getCart();
    expect(events).toEqual(["io", "query"]);
  });
});
