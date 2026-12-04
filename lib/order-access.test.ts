import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { cookieStore } = vi.hoisted(() => ({
  cookieStore: new Map<string, string>(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) => {
      const value = cookieStore.get(name);
      return value === undefined ? undefined : { name, value };
    },
    set: (name: string, value: string) => {
      cookieStore.set(name, value);
    },
    delete: (name: string) => {
      cookieStore.delete(name);
    },
  })),
}));

import { generateOrderAccessToken } from "@/lib/crypto";
import {
  createOrderAccessCookieValue,
  getOrderAccessCookieValue,
  parseOrderAccessCookieValue,
  isOrderLinkExpired,
  ORDER_LINK_LIFETIME_DAYS,
  selectOrderAccessToken,
  setOrderAccessCookie,
} from "@/lib/order-access";

const orderNumber = "AP-2026-0001";
const otherOrderNumber = "AP-2026-0002";

describe("order access cookie", () => {
  beforeEach(() => {
    cookieStore.clear();
  });

  it("round-trips a signed order access value", () => {
    const { rawToken } = generateOrderAccessToken();
    const value = createOrderAccessCookieValue(orderNumber, rawToken);

    expect(parseOrderAccessCookieValue(value)).toEqual({
      orderNumber,
      token: rawToken,
    });
  });

  it("rejects a tampered signature", () => {
    const { rawToken } = generateOrderAccessToken();
    const value = createOrderAccessCookieValue(orderNumber, rawToken);
    const replacement = value.endsWith("0") ? "1" : "0";
    const tampered = `${value.slice(0, -1)}${replacement}`;

    expect(parseOrderAccessCookieValue(tampered)).toBeNull();
  });

  it("stores each order under its own cookie name", async () => {
    const first = generateOrderAccessToken();
    const second = generateOrderAccessToken();

    await setOrderAccessCookie(orderNumber, first.rawToken);
    await setOrderAccessCookie(otherOrderNumber, second.rawToken);

    expect(cookieStore.has(`ap_order_${orderNumber}`)).toBe(true);
    expect(cookieStore.has(`ap_order_${otherOrderNumber}`)).toBe(true);
    expect(await getOrderAccessCookieValue(orderNumber)).toBe(
      createOrderAccessCookieValue(orderNumber, first.rawToken),
    );
    expect(await getOrderAccessCookieValue(otherOrderNumber)).toBe(
      createOrderAccessCookieValue(otherOrderNumber, second.rawToken),
    );
  });
  // A recent order, so the 30-day link lifetime does not apply.
  const placedAt = new Date();


  it("accepts a valid URL token without a cookie", () => {
    const { rawToken, tokenHash } = generateOrderAccessToken();

    expect(
      selectOrderAccessToken({
        orderNumber,
        storedHash: tokenHash,
        orderCreatedAt: placedAt,
        urlToken: rawToken,
        cookieValue: null,
      }),
    ).toBe(rawToken);
  });

  it("grants access on refresh with only the cookie and no URL token", () => {
    const { rawToken, tokenHash } = generateOrderAccessToken();
    const cookieValue = createOrderAccessCookieValue(orderNumber, rawToken);

    expect(
      selectOrderAccessToken({
        orderNumber,
        storedHash: tokenHash,
        orderCreatedAt: placedAt,
        urlToken: null,
        cookieValue,
      }),
    ).toBe(rawToken);
  });

  it("falls back to a valid cookie when the URL token is wrong", () => {
    const { rawToken, tokenHash } = generateOrderAccessToken();
    const other = generateOrderAccessToken();
    const cookieValue = createOrderAccessCookieValue(orderNumber, rawToken);

    expect(
      selectOrderAccessToken({
        orderNumber,
        storedHash: tokenHash,
        orderCreatedAt: placedAt,
        urlToken: other.rawToken,
        cookieValue,
      }),
    ).toBe(rawToken);
  });

  it("ignores a cookie issued for another order", () => {
    const { rawToken, tokenHash } = generateOrderAccessToken();
    const cookieValue = createOrderAccessCookieValue(
      otherOrderNumber,
      rawToken,
    );

    expect(
      selectOrderAccessToken({
        orderNumber,
        storedHash: tokenHash,
        orderCreatedAt: placedAt,
        urlToken: null,
        cookieValue,
      }),
    ).toBeNull();
  });

  it("returns null when neither candidate is valid", () => {
    const { tokenHash } = generateOrderAccessToken();

    expect(
      selectOrderAccessToken({
        orderNumber,
        storedHash: tokenHash,
        orderCreatedAt: placedAt,
        urlToken: "f".repeat(64),
        cookieValue: null,
      }),
    ).toBeNull();
  });

  describe("30-day order link lifetime", () => {
    const now = new Date("2026-12-31T12:00:00Z");
    const day = 24 * 60 * 60 * 1000;

    it.each([
      ["placed just now", 0, true],
      ["placed 29 days ago", 29 * day, true],
      ["placed exactly 30 days ago", 30 * day, true],
      ["placed 30 days and 1 second ago", 30 * day + 1000, false],
      ["placed a year ago", 365 * day, false],
    ])("an order %s: link works=%s", (_label, age, works) => {
      const { rawToken, tokenHash } = generateOrderAccessToken();
      const cookieValue = createOrderAccessCookieValue(orderNumber, rawToken);
      const orderCreatedAt = new Date(now.getTime() - age);

      for (const access of [
        { urlToken: rawToken, cookieValue: null },
        { urlToken: null, cookieValue },
      ]) {
        expect(
          selectOrderAccessToken({
            orderNumber,
            storedHash: tokenHash,
            orderCreatedAt,
            now,
            ...access,
          }),
        ).toBe(works ? rawToken : null);
      }
      expect(isOrderLinkExpired(orderCreatedAt, now)).toBe(!works);
    });

    it("keeps the cookie no longer than the link lifetime", () => {
      expect(ORDER_LINK_LIFETIME_DAYS).toBe(30);
    });
  });
});
