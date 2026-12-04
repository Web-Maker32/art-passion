import { formatPrice } from "@/lib/format";
import { formatRelativeTime } from "@/lib/admin-display";

/**
 * Shared admin formatters. Money is whole rupees ("Rs 1,200"); dates and
 * times are always shown in Asia/Karachi ("3 Dec, 10:40 am"), with the year
 * added only when it is not the current Karachi year.
 */

export const formatMoney = (rupees: number): string => formatPrice(rupees);

const TIME_ZONE = "Asia/Karachi";

const partsFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

function karachiParts(date: Date) {
  const parts = Object.fromEntries(
    partsFormatter
      .formatToParts(date)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  ) as Record<string, string>;
  return {
    day: parts.day,
    month: parts.month,
    year: parts.year,
    hour: parts.hour,
    minute: parts.minute,
    period: (parts.dayPeriod ?? "").toLowerCase().replace(/\./g, ""),
  };
}

/** "3 Dec" (or "3 Dec 2025" outside the current year). */
export function formatAdminDate(date: Date, now: Date = new Date()): string {
  const p = karachiParts(date);
  const sameYear = karachiParts(now).year === p.year;
  return sameYear ? `${p.day} ${p.month}` : `${p.day} ${p.month} ${p.year}`;
}

/** "3 Dec, 10:40 am" (or "3 Dec 2025, 10:40 am" outside the current year). */
export function formatAdminDateTime(date: Date, now: Date = new Date()): string {
  const p = karachiParts(date);
  return `${formatAdminDate(date, now)}, ${p.hour}:${p.minute} ${p.period}`;
}

/** "5m ago" for recent times, otherwise the date. */
export function formatAdminRelative(date: Date, now: Date = new Date()): string {
  return formatRelativeTime(date, now);
}
