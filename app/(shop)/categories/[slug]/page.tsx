import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/seo/JsonLd";
import { Breadcrumb } from "@/components/storefront/breadcrumb";
import { CategoryChips } from "@/components/storefront/category-chips";
import { Container } from "@/components/storefront/container";
import { ProductFiltersPanel } from "@/components/storefront/product-filters";
import { ProductGrid } from "@/components/storefront/product-grid";
import { SectionHeading } from "@/components/storefront/section-heading";
import {
  getCategoryDescription,
  getCategoryMetaDescription,
} from "@/lib/catalog";
import {
  getCategoryBySlug,
  getPublishedCategories,
  getPublishedCategorySlugs,
} from "@/lib/queries/categories";
import { getPublishedProducts } from "@/lib/queries/products";
import { buildBreadcrumbJsonLd } from "@/lib/seo/json-ld";
import {
  parseProductFilters,
  type SearchParamsRecord,
} from "@/lib/product-filters";

export async function generateStaticParams() {
  const slugs = await getPublishedCategorySlugs();
  // Cache Components requires at least one param. With an empty catalogue the
  // placeholder prerenders the notFound() shell (Next docs: generate-static-params).
  return slugs.length > 0 ? slugs : [{ slug: "__placeholder__" }];
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParamsRecord>;
}): Promise<Metadata> {
  const [{ slug }, rawSearchParams] = await Promise.all([params, searchParams]);
  const category = await getCategoryBySlug(slug);
  if (!category) {
    return {
      title: "Category not found",
      robots: { index: false, follow: false },
    };
  }

  const products = await getPublishedProducts({ categorySlug: slug });
  const image = products[0]?.images[0]?.url;
  const description = getCategoryMetaDescription(category);
  const path = `/categories/${category.slug}`;

  return {
    title: category.name,
    description,
    alternates: { canonical: path },
    // Filtered views are thin duplicates of the clean category listing.
    robots:
      Object.keys(rawSearchParams).length > 0
        ? { index: false, follow: true }
        : undefined,
    openGraph: {
      title: `${category.name} | Art Passion`,
      description,
      url: path,
      type: "website",
      // This replaces the layout's openGraph, so a category without product
      // photos needs the store image stated here.
      images: [
        image
          ? { url: image, alt: category.name }
          : {
              url: "/og-image.png",
              width: 1200,
              height: 630,
              alt: "Art Passion - the passion of art",
            },
      ],
    },
  };
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParamsRecord>;
}) {
  const [{ slug }, rawSearchParams] = await Promise.all([params, searchParams]);
  const [category, categories] = await Promise.all([
    getCategoryBySlug(slug),
    getPublishedCategories(),
  ]);

  if (!category) notFound();

  const filters = parseProductFilters(rawSearchParams);
  const [products] = await Promise.all([
    getPublishedProducts({ categorySlug: slug, filters }),
  ]);
  const description = getCategoryDescription(category);
  const breadcrumbItems = [
    { name: "Home", path: "/" },
    { name: "Shop", path: "/products" },
    { name: category.name, path: `/categories/${category.slug}` },
  ];

  return (
    <Container className="py-10 lg:py-14">
      <JsonLd data={buildBreadcrumbJsonLd(breadcrumbItems)} />
      <Breadcrumb items={breadcrumbItems} />
      <SectionHeading
        description={description}
        eyebrow="Handmade collection"
        level={1}
        title={category.name}
      />
      <CategoryChips
        activeSlug={slug}
        categories={categories}
        className="mb-6"
      />
      <ProductFiltersPanel
        categories={categories}
        filters={filters}
        lockedCategory={slug}
      />
      <div className="mt-8">
        <ProductGrid
          emptyMessage="This collection is still being prepared. Browse the full shop to see everything that is available now."
          emptyTitle="More handmade pieces coming soon"
          heading={`${category.name} products`}
          listClassName="pb-24 sm:pb-28"
          products={products}
        />
      </div>
    </Container>
  );
}
