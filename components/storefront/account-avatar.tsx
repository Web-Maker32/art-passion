import { cn } from "cn";

/**
 * "ayesha khan" → "A". Uses the first character of the first name (whole
 * characters, so accented or non-Latin letters stay intact). Empty when the
 * name has no letter or number to show.
 */
export function initialOf(name: string): string {
  const first = Array.from(name.trim())[0] ?? "";
  return /[\p{L}\p{N}]/u.test(first) ? first.toLocaleUpperCase() : "";
}

/**
 * A round avatar with the customer's first initial: teal with a gold letter
 * and a thin gold ring so it stands out on the teal header in both themes.
 * Decorative: the link or label around it names it for screen readers.
 */
export function AccountAvatar({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const initial = initialOf(name);
  return (
    <span
      aria-hidden="true"
      className={cn(
        "bg-brand text-gold-light ring-gold/70 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs leading-none font-semibold ring-1 select-none",
        className,
      )}
      data-slot="account-avatar"
    >
      {initial || "•"}
    </span>
  );
}
