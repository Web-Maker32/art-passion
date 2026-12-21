import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import { CtaLink } from "@/components/content/cta";
import {
  CategorySuggestions,
  suggestionChip,
} from "@/components/storefront/category-suggestions";
import { Container } from "@/components/storefront/container";
import { ProductGrid } from "@/components/storefront/product-grid";
import { SectionHeading } from "@/components/storefront/section-heading";
import { Button } from "@/components/ui/button";
import { getAllCategories } from "@/lib/queries/categories";
import { searchPublishedProducts } from "@/lib/queries/products";

const suggestedTerms = ["felt", "coloring kit", "painting kit", "gift set"];

export const metadata: Metadata = {
  title: "Search handmade products",
  description:
    "Search Art Passion's handmade gifts, felt sets, and creative kits.",
  // Search results are generated from a query string, so they are never indexed.
  robots: { index: false, follow: false },
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const params = await searchParams;
  const query = (Array.isArray(params.q) ? params.q[0] : (params.q ?? ""))
    .trim()
    .slice(0, 100);
  const products = query ? await searchPublishedProducts(query) : [];
  // Only the "no results" panel suggests categories.
  const categories =
    query && products.length === 0 ? await getAllCategories() : [];

  return (
    <Container className="py-10 lg:py-14">
      <SectionHeading
        description="Find a handmade piece, creative kit, or thoughtful gift."
        eyebrow="Search the shop"
        level={1}
        title="Search the collection"
      />
      <form action="/search" className="mb-8 flex max-w-2xl gap-2">
        {/* No id: Next keeps earlier search pages mounted (hidden), so a
            fixed id would be duplicated. aria-label names the field. */}
        <div className="relative min-w-0 flex-1">
          <Search
            aria-hidden="true"
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2"
          />
          <input
            aria-label="Search products"
            autoComplete="off"
            className="border-input bg-background text-foreground duration-interaction ease-interaction h-12 w-full rounded-xl border pr-4 pl-11 transition-colors"
            defaultValue={query}
            maxLength={100}
            name="q"
            placeholder="Try “felt animals” or “painting kit”"
            type="search"
          />
        </div>
        <Button className="shrink-0" size="lg" type="submit">
          Search
        </Button>
      </form>
      {query ? (
        <>
          <p className="text-muted-foreground mb-5 text-sm" aria-live="polite">
            {products.length} {products.length === 1 ? "result" : "results"} for{" "}
            <span className="text-foreground font-semibold">“{query}”</span>
          </p>
          {products.length > 0 ? (
            <ProductGrid
              emptyMessage="Try a different word, or browse all of our handmade pieces."
              emptyTitle="We could not find a match"
              heading="Search results"
              listClassName="pb-24 sm:pb-28"
              products={products}
            />
          ) : (
            <div className="border-silver-strong bg-muted/60 rounded-2xl border border-dashed px-6 py-10">
              <h2 className="font-heading text-center text-xl font-semibold">
                No results for “{query}”
              </h2>
              <p className="text-muted-foreground mx-auto mt-2 max-w-lg text-center">
                Check the spelling or try a broader word. These usually help:
              </p>
              <ul className="mt-4 flex flex-wrap justify-center gap-2">
                {suggestedTerms.map((term) => (
                  <li key={term}>
                    <Link
                      className={suggestionChip}
                      href={`/search?q=${encodeURIComponent(term)}`}
                    >
                      {term}
                    </Link>
                  </li>
                ))}
              </ul>
              <CategorySuggestions
                categories={categories}
                label="Or browse a collection:"
              />
              <div className="mt-7 flex flex-wrap justify-center gap-3">
                <CtaLink href="/products">Browse all products</CtaLink>
                <CtaLink href="/contact" variant="outline">
                  Ask us for help
                </CtaLink>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="border-silver-strong bg-muted/60 rounded-2xl border border-dashed px-6 py-12 text-center">
          <Search
            aria-hidden="true"
            className="text-gold-text mx-auto size-8"
          />
          <p className="text-muted-foreground mx-auto mt-3 max-w-md">
            Enter a title, material, or idea to search our collection.
          </p>
        </div>
      )}
    </Container>
  );
}
