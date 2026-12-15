const orderDateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Karachi",
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** "8 Dec 2026", in Pakistan time. */
export function formatOrderDate(value: Date): string {
  return orderDateFormatter.format(value);
}

/** Machine-readable date for <time dateTime>. */
export function isoDate(value: Date): string {
  return value.toISOString();
}
