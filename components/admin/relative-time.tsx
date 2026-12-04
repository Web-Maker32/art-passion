import { cn } from "cn";
import { formatAdminDateTime, formatAdminRelative } from "@/lib/admin-format";

/**
 * "5m ago", with the exact Karachi time as a tooltip and for screen readers.
 */
export function RelativeTime({
  date,
  now,
  className,
}: {
  date: Date;
  now?: Date;
  className?: string;
}) {
  const exact = formatAdminDateTime(date, now);
  return (
    <time className={cn(className)} dateTime={date.toISOString()} title={exact}>
      <span aria-hidden="true">{formatAdminRelative(date, now)}</span>
      <span className="sr-only">{exact}</span>
    </time>
  );
}
