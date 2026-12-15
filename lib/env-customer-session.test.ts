import { describe, expect, it } from "vitest";
import { CUSTOMER_SESSION_MAX_DAYS, customerSessionDaysSchema } from "@/lib/env";

describe("CUSTOMER_SESSION_DAYS", () => {
  it("defaults to 400 days, the longest browsers allow, when not set or blank", () => {
    expect(CUSTOMER_SESSION_MAX_DAYS).toBe(400);
    expect(customerSessionDaysSchema.parse(undefined)).toBe(400);
    expect(customerSessionDaysSchema.parse("")).toBe(400);
    expect(customerSessionDaysSchema.parse("  ")).toBe(400);
  });

  it("reads a whole number of days", () => {
    expect(customerSessionDaysSchema.parse("30")).toBe(30);
    expect(customerSessionDaysSchema.parse(" 1 ")).toBe(1);
    expect(customerSessionDaysSchema.parse("400")).toBe(400);
  });

  it("refuses values a browser would not keep or that make no sense", () => {
    for (const value of ["0", "-5", "401", "1000", "1.5", "thirty"]) {
      expect(customerSessionDaysSchema.safeParse(value).success, value).toBe(false);
    }
  });
});
