import { describe, expect, it } from "vitest";
import {
  formatAdminDate,
  formatAdminDateTime,
  formatAdminRelative,
  formatMoney,
} from "@/lib/admin-format";

const NOW = new Date("2026-12-03T07:00:00Z"); // 3 Dec 2026, 12:00 pm Karachi

describe("admin formatters", () => {
  it("formats whole rupees", () => {
    expect(formatMoney(1200)).toMatch(/^Rs\s1,200$/);
    expect(formatMoney(0)).toMatch(/^Rs\s0$/);
  });

  it("shows Karachi date and time like 3 Dec, 10:40 am", () => {
    expect(formatAdminDateTime(new Date("2026-12-03T05:40:00Z"), NOW)).toBe(
      "3 Dec, 10:40 am",
    );
    expect(formatAdminDateTime(new Date("2026-12-03T13:05:00Z"), NOW)).toBe(
      "3 Dec, 6:05 pm",
    );
  });

  it("uses Karachi's calendar day near midnight UTC", () => {
    // 2 Dec 20:30 UTC is already 3 Dec 01:30 in Karachi.
    expect(formatAdminDateTime(new Date("2026-12-02T20:30:00Z"), NOW)).toBe(
      "3 Dec, 1:30 am",
    );
  });

  it("adds the year only outside the current year", () => {
    expect(formatAdminDate(new Date("2025-06-01T07:00:00Z"), NOW)).toBe("1 Jun 2025");
    expect(formatAdminDate(new Date("2026-06-01T07:00:00Z"), NOW)).toBe("1 Jun");
  });

  it("gives relative time for recent moments", () => {
    expect(formatAdminRelative(new Date(NOW.getTime() - 5 * 60_000), NOW)).toBe("5m ago");
  });
});
