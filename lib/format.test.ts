import { describe, expect, it } from "vitest";
import { formatPrice, pluralize, pluralWord } from "@/lib/format";

describe("formatPrice", () => {
  it("formats whole rupees as PKR with thousands separators", () => {
    expect(formatPrice(123456)).toContain("123,456");
    expect(formatPrice(123456)).toContain("Rs");
    expect(formatPrice(123456)).not.toContain(".");
  });

  it("does not divide rupee amounts or add decimal places", () => {
    expect(formatPrice(1800)).toContain("1,800");
    expect(formatPrice(1800)).not.toContain(".00");
  });
});

describe("pluralize", () => {
  it("uses the singular only for exactly one", () => {
    expect(pluralize(1, "item")).toBe("1 item");
    expect(pluralize(0, "item")).toBe("0 items");
    expect(pluralize(2, "item")).toBe("2 items");
  });

  it("formats large counts and takes irregular plurals", () => {
    expect(pluralize(1200, "item")).toBe("1,200 items");
    expect(pluralize(1, "category", "categories")).toBe("1 category");
    expect(pluralize(3, "category", "categories")).toBe("3 categories");
  });

  it("gives just the word with pluralWord", () => {
    expect(pluralWord(1, "order")).toBe("order");
    expect(pluralWord(5, "order")).toBe("orders");
  });
});
