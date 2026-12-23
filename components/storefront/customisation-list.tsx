import { cn } from "cn";
import type { CustomisationLine } from "@/lib/customisation";

/**
 * The Customise choices under a cart or order line. Renders nothing for a
 * standard item or an older order. Text is escaped by React.
 */
export function CustomisationList({
  lines,
  className,
}: {
  lines: CustomisationLine[];
  className?: string;
}) {
  if (lines.length === 0) return null;
  return (
    <ul
      aria-label="Customised"
      className={cn(
        "text-muted-foreground mt-1 space-y-0.5 text-sm [overflow-wrap:anywhere]",
        className,
      )}
    >
      {lines.map((line, index) => (
        <li key={index}>
          <span className="font-medium">{line.label}:</span>{" "}
          <bdi>{line.value}</bdi>
        </li>
      ))}
    </ul>
  );
}
