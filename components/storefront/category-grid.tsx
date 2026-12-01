import Link from "next/link";
import {
  ArrowRight,
  Brush,
  Gift,
  Palette,
  Shapes,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";
import { ScrollReveal } from "@/components/storefront/scroll-reveal";
import { getCategoryDescription } from "@/lib/catalog";
import type { StoreCategory } from "@/lib/queries/categories";

type CategoryAppearance = {
  Icon: LucideIcon;
  card: string;
  icon: string;
  desc: string;
  meta: string;
};

const cleanCard = {
  card: "bg-card text-card-foreground border-silver",
  icon: "bg-gold/20 text-gold-text dark:text-gold-light",
  desc: "text-muted-foreground",
  meta: "text-brand dark:text-gold-light",
};

// Keyed by slug, which never changes on rename, so a collection keeps its look
// whatever its name or position: solid teal, solid gold, a clean card and a
// soft teal tint. Pink/orchid stay tiny accents elsewhere.
const appearances = new Map<string, CategoryAppearance>([
  [
    "felt-sets",
    {
      Icon: Shapes,
      card: "bg-brand text-brand-foreground border-transparent",
      icon: "bg-brand-foreground/15 text-gold-light",
      desc: "text-brand-foreground/85",
      meta: "text-gold-light",
    },
  ],
  [
    "coloring-kits",
    {
      Icon: Palette,
      card: "bg-gold-light text-brand-deep border-transparent",
      icon: "bg-brand/10 text-brand",
      desc: "text-brand-deep/80",
      meta: "text-brand",
    },
  ],
  ["painting-kits", { Icon: Brush, ...cleanCard }],
  [
    "gift-sets",
    {
      Icon: Gift,
      card: "bg-teal-50 text-teal-950 border-teal-200 dark:bg-teal-900/40 dark:text-teal-50 dark:border-teal-700",
      icon: "bg-teal-600/15 text-teal-700 dark:bg-teal-400/20 dark:text-teal-200",
      desc: "text-teal-800/80 dark:text-teal-100/80",
      meta: "text-teal-700 dark:text-teal-200",
    },
  ],
]);

/** Categories added in the admin share one clean card. */
const fallbackAppearance: CategoryAppearance = { Icon: Sparkles, ...cleanCard };

/** Above this many, phones show short rows instead of full-height cards. */
const MAX_FULL_CARDS_ON_PHONE = 6;

export function CategoryGrid({ categories }: { categories: StoreCategory[] }) {
  if (categories.length === 0) {
    return (
      <p className="border-silver-strong bg-muted/60 text-muted-foreground rounded-2xl border border-dashed px-6 py-10 text-center">
        Our collections are being prepared. Please come back soon.
      </p>
    );
  }

  const compact = categories.length > MAX_FULL_CARDS_ON_PHONE;

  return (
    <ul
      className={cn(
        "grid gap-4 sm:grid-cols-2 lg:grid-cols-4",
        compact && "max-sm:gap-2",
      )}
    >
      {categories.map((category) => {
        const { Icon, ...tone } =
          appearances.get(category.slug) ?? fallbackAppearance;
        const count = category._count.products;
        return (
          <li className="min-w-0" key={category.id}>
            <ScrollReveal className="h-full">
              <Link
                className={cn(
                  "group shadow-card motion-safe:lift hover-fine:hover:border-brand-gold focus-visible:border-brand-gold relative z-30 flex h-full min-h-52 flex-col rounded-3xl border p-6",
                  tone.card,
                  compact &&
                    "max-sm:min-h-0 max-sm:flex-row max-sm:items-center max-sm:gap-3 max-sm:rounded-2xl max-sm:p-3",
                )}
                href={`/categories/${category.slug}`}
              >
                <span
                  className={cn(
                    "inline-flex size-12 shrink-0 items-center justify-center rounded-2xl",
                    tone.icon,
                  )}
                >
                  <Icon aria-hidden="true" className="size-6" />
                </span>
                <h3
                  className={cn(
                    "font-heading mt-5 text-2xl font-bold wrap-anywhere",
                    compact &&
                      "max-sm:mt-0 max-sm:min-w-0 max-sm:flex-1 max-sm:text-lg",
                  )}
                >
                  {category.name}
                </h3>
                <span
                  className={cn(
                    "mt-2 block text-sm leading-relaxed wrap-anywhere",
                    tone.desc,
                    compact && "max-sm:hidden",
                  )}
                >
                  {getCategoryDescription(category)}
                </span>
                <span
                  className={cn(
                    "mt-auto flex items-center justify-between gap-2 pt-5 text-sm font-semibold",
                    tone.meta,
                    compact && "max-sm:mt-0 max-sm:pt-0",
                  )}
                >
                  <span className={cn(compact && "max-sm:sr-only")}>
                    {count > 0
                      ? `${count} lovely ${count === 1 ? "find" : "finds"}`
                      : "Explore the collection"}
                  </span>
                  <ArrowRight
                    aria-hidden="true"
                    className="duration-interaction ease-interaction size-4 shrink-0 transition-transform motion-safe:group-hover:translate-x-1 motion-safe:group-focus-visible:translate-x-1"
                  />
                </span>
              </Link>
            </ScrollReveal>
          </li>
        );
      })}
    </ul>
  );
}
