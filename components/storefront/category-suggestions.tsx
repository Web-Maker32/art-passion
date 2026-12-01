import Link from "next/link";
import type { StoreCategory } from "@/lib/queries/categories";

export const suggestionChip =
  "focus-visible:outline-ring inline-flex min-h-11 max-w-full items-center rounded-full border border-silver bg-card px-4 py-2 text-sm font-medium wrap-anywhere transition-colors duration-interaction hover-fine:hover:border-brand-gold hover-fine:hover:text-brand dark:hover-fine:hover:text-gold-light focus-visible:outline-2 focus-visible:outline-offset-2";

/** A line of text and wrapping category chips; nothing when there are none. */
export function CategorySuggestions({
  categories,
  label,
}: {
  categories: StoreCategory[];
  label: string;
}) {
  if (categories.length === 0) return null;

  return (
    <>
      <p className="text-muted-foreground mt-6 text-center text-sm">{label}</p>
      <ul className="mt-2 flex flex-wrap justify-center gap-2">
        {categories.map((category) => (
          <li className="max-w-full" key={category.id}>
            <Link
              className={suggestionChip}
              href={`/categories/${category.slug}`}
            >
              {category.name}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
