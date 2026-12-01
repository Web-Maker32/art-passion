/**
 * The four original categories: seed data, plus their hand-written copy and
 * display order. This is NOT the list of store categories. The database is, so
 * anything that lists categories must use lib/queries/categories.ts.
 */

export type StoreCategoryDefinition = {
  name: string;
  slug: string;
  description: string;
  /** 150-160 character description used for the category page metadata. */
  metaDescription: string;
};

export const storeCategories: StoreCategoryDefinition[] = [
  {
    name: "Felt Play Sets",
    slug: "felt-sets",
    description: "Hand-stitched felt friends for imaginative, screen-free play.",
    metaDescription:
      "Soft felt play sets with hand-stitched animals and quiet details, made one at a time in Pakistan for imaginative, screen-free play at home or on the go.",
  },
  {
    name: "Coloring Kits",
    slug: "coloring-kits",
    description: "Thoughtful coloring kits for little creators.",
    metaDescription:
      "Coloring kits for little creators, assembled by hand in Pakistan with crayons, printed pages and everything a little creator needs to start coloring right away.",
  },
  {
    name: "Painting Kits",
    slug: "painting-kits",
    description: "Simple painting kits with everything needed to begin.",
    metaDescription:
      "Painting kits with paints, brushes and paper, packed by hand in Pakistan so children and beginners can start creating at home straight out of the box.",
  },
  {
    name: "Gift Sets",
    slug: "gift-sets",
    description: "Handmade gifts made to bring a little joy to someone special.",
    metaDescription:
      "Handmade gift sets from Art Passion, hand-chosen and packed in Pakistan for birthdays, thank-yous and small celebrations that deserve something personal.",
  },
];

type CategoryLabel = { name: string; slug: string };

function findDefinition(slug: string): StoreCategoryDefinition | undefined {
  return storeCategories.find((category) => category.slug === slug);
}

/** Short visible description, with a fallback for categories added in admin. */
export function getCategoryDescription({ name, slug }: CategoryLabel): string {
  return (
    findDefinition(slug)?.description ??
    `Explore handmade pieces in ${name} at Art Passion.`
  );
}

/** Search description, with a fallback for categories added in admin. */
export function getCategoryMetaDescription({
  name,
  slug,
}: CategoryLabel): string {
  return (
    findDefinition(slug)?.metaDescription ??
    `Explore handmade pieces in ${name} at Art Passion, made by hand in Pakistan and posted anywhere in the country.`
  );
}

/** The original categories first, in their usual order, then the rest as given. */
export function sortCategoriesForDisplay<T extends { slug: string }>(
  categories: T[],
): T[] {
  const rank = ({ slug }: T) => {
    const index = storeCategories.findIndex((item) => item.slug === slug);
    return index === -1 ? storeCategories.length : index;
  };
  return [...categories].sort((left, right) => rank(left) - rank(right));
}
