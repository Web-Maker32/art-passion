import type { Metadata } from "next";
import Link from "next/link";
import { CategoryChips } from "@/components/storefront/category-chips";
import { Container } from "@/components/storefront/container";
import { ProductFiltersPanel } from "@/components/storefront/product-filters";
import { ProductGrid } from "@/components/storefront/product-grid";
import { SectionHeading } from "@/components/storefront/section-heading";
import { getPublishedCategories } from "@/lib/queries/categories";
import { getPublishedProducts } from "@/lib/queries/products";
import {
  hasNarrowingFilters,
  parseProductFilters,
  type SearchParamsRecord,
} from "@/lib/product-filters";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}): Promise<Metadata> {
  const hasFilters = Object.keys(await searchParams).length > 0;

  return {
    title: "Shop handmade",
    description:
      "Browse every handmade Art Passion piece: felt play sets, coloring kits, painting kits and gift sets, made by hand in Pakistan and posted to your door.",
    alternates: { canonical: "/products" },
    // Filtered and paginated views are thin duplicates of the clean listing.
    robots: hasFilters ? { index: false, follow: true } : undefined,
    openGraph: {
      title: "Shop handmade | Art Passion",
      description:
        "Browse every handmade Art Passion piece: felt play sets, coloring kits, painting kits and gift sets, made by hand in Pakistan and posted to your door.",
      url: "/products",
      type: "website",
      images: [
        {
          url: "/og-image.png",
          width: 1200,
          height: 630,
          alt: "Art Passion - the passion of art",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: "Shop handmade | Art Passion",
      description:
        "Browse every handmade Art Passion piece: felt play sets, coloring kits, painting kits and gift sets, made by hand in Pakistan and posted to your door.",
      images: {
        url: "/og-image.png",
        alt: "Art Passion - the passion of art",
      },
    },
  };
}

const PAGE_SIZE = 12;

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  const filters = parseProductFilters(await searchParams);
  const narrowed = hasNarrowingFilters(filters);
  const [categories, products] = await Promise.all([
    getPublishedCategories(),
    getPublishedProducts({ filters }),
  ]);
  const totalPages = Math.max(1, Math.ceil(products.length / PAGE_SIZE));
  const currentPage = Math.min(filters.page, totalPages);
  const pagedProducts = products.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  return (
    // Bottom padding keeps the last cards and the page links clear of the
    // floating WhatsApp button (48px + 16px offset + its 12px clearance).
    <Container className="pt-10 pb-28 lg:pt-14 lg:pb-32">
      <SectionHeading
        description="Discover handmade play sets, creative kits, and gifts made with care."
        eyebrow="Handmade in Pakistan"
        level={1}
        title="Shop the collection"
      />
      <CategoryChips
        activeSlug={filters.category}
        categories={categories}
        className="mb-6"
      />
      <ProductFiltersPanel
        categories={categories}
        filters={filters}
        resultCount={products.length}
      />
      <ProductGrid
        emptyAction={
          narrowed
            ? { href: "/products", label: "Clear filters" }
            : { href: "/custom-order", label: "Request a custom order" }
        }
        emptyMessage={
          narrowed
            ? "Try adjusting your filters, or explore all of our handmade pieces."
            : "New handmade pieces are on the way. You can also ask us to make something for you."
        }
        emptyTitle={
          narrowed
            ? "No products match those filters"
            : "No products are available right now"
        }
        heading="Products"
        products={pagedProducts}
      />
      {totalPages > 1 && (
        <nav
          aria-label="Product pages"
          className="mt-10 flex items-center justify-center gap-3 sm:gap-4"
        >
          {currentPage > 1 && (
            <PageLink
              page={currentPage - 1}
              searchParams={await searchParams}
              text="Previous"
            />
          )}
          <span
            aria-current="page"
            className="text-muted-foreground text-sm font-medium"
          >
            Page {currentPage} of {totalPages}
          </span>
          {currentPage < totalPages && (
            <PageLink
              page={currentPage + 1}
              searchParams={await searchParams}
              text="Next"
            />
          )}
        </nav>
      )}
    </Container>
  );
}

function PageLink({
  page,
  searchParams,
  text,
}: {
  page: number;
  searchParams: SearchParamsRecord;
  text: string;
}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (Array.isArray(value)) {
      for (const item of value) params.append(key, item);
    } else if (value) {
      params.set(key, value);
    }
  }
  params.set("page", String(page));

  return (
    <Link
      className="border-silver bg-card duration-interaction hover-fine:hover:border-brand-gold hover-fine:hover:text-brand dark:hover-fine:hover:text-gold-light active:border-brand-gold active:bg-brand-gold/10 focus-visible:outline-ring inline-flex min-h-11 items-center rounded-lg border px-4 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
      href={`/products?${params.toString()}`}
    >
      {text}
    </Link>
  );
}
