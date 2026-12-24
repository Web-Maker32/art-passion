import { describe, expect, it } from "vitest";
import {
  cleanLine,
  cleanParagraphs,
  isPlainLine,
  isPlainText,
} from "@/lib/plain-text";

describe("cleanLine", () => {
  it("drops invisible characters and extra spaces", () => {
    expect(cleanLine("  Sky\u200B \u00A0 blue\uFEFF ")).toBe("Sky blue");
    expect(cleanLine("\u200B\u200D ")).toBe("");
  });

  it("keeps the joiners that Urdu words and emoji need", () => {
    expect(cleanLine("می\u200Cخواہم")).toBe("می\u200Cخواہم");
    expect(cleanLine("👩\u200D🎨")).toBe("👩\u200D🎨");
  });

  it("leaves line breaks for the check to refuse", () => {
    expect(isPlainLine(cleanLine("Eid\nparty"))).toBe(false);
  });
});

describe("cleanParagraphs", () => {
  it("keeps line breaks, written one way", () => {
    expect(cleanParagraphs(" One\r\nTwo\rThree ")).toBe("One\nTwo\nThree");
  });
});

it("stays fast on a very long run of spaces", () => {
  const value = `a${" ".repeat(300_000)}b`;
  const start = performance.now();
  expect(cleanParagraphs(value)).toBe(value);
  expect(performance.now() - start).toBeLessThan(2_000);
});

describe("plain text checks", () => {
  it("allows line breaks and tabs only in longer text", () => {
    expect(isPlainText("One\n\tTwo")).toBe(true);
    expect(isPlainLine("One\tTwo")).toBe(false);
  });

  it.each([
    ["a direction override", "abc\u202Ecba"],
    ["a null character", "a\u0000b"],
    ["half an emoji", "a\uD83D"],
  ])("refuses %s", (_name, value) => {
    expect(isPlainLine(value)).toBe(false);
    expect(isPlainText(value)).toBe(false);
  });

  it("accepts Urdu and whole emoji", () => {
    expect(isPlainLine("سالگرہ 🎂")).toBe(true);
  });
});
