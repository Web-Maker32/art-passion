import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import type { StoreCategory } from "@/lib/queries/categories";

const mocks = vi.hoisted(() => ({
  getAllCategories: vi.fn(),
  getPublishedCategories: vi.fn(),
  getCategoryBySlug: vi.fn(),
  getPublishedProducts: vi.fn(),
  searchPublishedProducts: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NOT_FOUND");
  }),
}));

vi.mock("@/lib/queries/categories", () => ({
  getAllCategories: mocks.getAllCategories,
  getPublishedCategories: mocks.getPublishedCategories,
  getCategoryBySlug: mocks.getCategoryBySlug,
  getPublishedCategorySlugs: vi.fn(async () => []),
}));
vi.mock("@/lib/queries/products", () => ({
  getPublishedProducts: mocks.getPublishedProducts,
  searchPublishedProducts: mocks.searchPublishedProducts,
}));
vi.mock("next/navigation", () => ({
  notFound: mocks.notFound,
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/components/seo/JsonLd", () => ({ JsonLd: () => null }));
vi.mock("@/components/logo", () => ({ Logo: () => null }));
vi.mock("@/components/storefront/product-grid", () => ({
  ProductGrid: ({ emptyTitle }: { emptyTitle?: string }) => (
    <div>{emptyTitle}</div>
  ),
}));
// The home page is tested without its chrome; the footer has its own tests.
vi.mock("@/components/storefront/site-header", () => ({
  SiteHeader: () => null,
}));
vi.mock("@/components/storefront/whatsapp-float", () => ({
  WhatsAppFloat: () => null,
}));

import CategoryPage, {
  generateMetadata,
} from "@/app/(shop)/categories/[slug]/page";
import ProductNotFound from "@/app/(shop)/products/[slug]/not-found";
import SearchPage from "@/app/(shop)/search/page";
import Home from "@/app/(shop)/page";
import { CategoryGrid } from "@/components/storefront/category-grid";
import { SiteFooter } from "@/components/storefront/site-footer";
import { StorefrontChrome } from "@/components/storefront/storefront-chrome";
import { storeCategories } from "@/lib/catalog";

function category(slug: string, name: string, products = 0): StoreCategory {
  return { id: slug, slug, name, _count: { products } };
}

const originals = storeCategories.map(({ slug, name }) => category(slug, name));
const wallArt = category("wall-art", "Wall Art");
const many = Array.from({ length: 20 }, (_, index) =>
  category(`extra-${index}`, `Extra ${index}`),
);

async function toDom(node: ReactNode) {
  // prerender waits for async Server Components such as the chrome's footer.
  const { prerender } = await import("react-dom/static");
  const { prelude } = await prerender(node);
  const root = document.createElement("div");
  root.innerHTML = await new Response(prelude as ReadableStream).text();
  return root;
}

function categoryLinks(root: ParentNode) {
  return [
    ...root.querySelectorAll<HTMLAnchorElement>('a[href^="/categories/"]'),
  ].map((link) => link.getAttribute("href"));
}

const hrefs = (list: StoreCategory[]) =>
  list.map(({ slug }) => `/categories/${slug}`);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getAllCategories.mockResolvedValue([...originals, wallArt]);
  mocks.getPublishedCategories.mockResolvedValue([]);
  mocks.getPublishedProducts.mockResolvedValue([]);
  mocks.searchPublishedProducts.mockResolvedValue([]);
});

describe("CategoryGrid", () => {
  it.each([
    ["felt-sets", "lucide-shapes", "bg-brand"],
    ["coloring-kits", "lucide-palette", "bg-gold-light"],
    ["painting-kits", "lucide-brush", "bg-card"],
    ["gift-sets", "lucide-gift", "bg-teal-50"],
  ])(
    "keeps the look and copy of %s in any position and after a rename",
    async (slug, icon, tone) => {
      const root = await toDom(
        <CategoryGrid categories={[wallArt, category(slug, "Renamed", 1)]} />,
      );
      const link = root.querySelector(`a[href="/categories/${slug}"]`)!;

      expect(link.querySelector("h3")).toHaveTextContent("Renamed");
      expect(link).toHaveClass(tone);
      expect(link.querySelector(`.${icon}`)).not.toBeNull();
      expect(link).toHaveTextContent(
        storeCategories.find((item) => item.slug === slug)!.description,
      );
      expect(link).toHaveTextContent("1 lovely find");
    },
  );

  it.each(["wall-art", "constructor"])(
    "gives the new category %s a fallback look and description",
    async (slug) => {
      const root = await toDom(
        <CategoryGrid categories={[category(slug, "Wall Art")]} />,
      );
      const link = root.querySelector("a")!;

      expect(link).toHaveClass("bg-card");
      expect(link.querySelector(".lucide-sparkles")).not.toBeNull();
      expect(link).toHaveTextContent(
        "Explore handmade pieces in Wall Art at Art Passion.",
      );
      expect(link).toHaveTextContent("Explore the collection");
    },
  );

  it("shows a friendly message when there are no categories", async () => {
    const root = await toDom(<CategoryGrid categories={[]} />);
    expect(root).toHaveTextContent("Our collections are being prepared");
    expect(root.querySelector("ul")).toBeNull();
  });

  it("uses short rows on phones only when there are many categories", async () => {
    const few = await toDom(<CategoryGrid categories={originals} />);
    const lots = await toDom(<CategoryGrid categories={many} />);

    expect(few.querySelector("a")).not.toHaveClass("max-sm:flex-row");
    expect(lots.querySelector("a")).toHaveClass("max-sm:flex-row");
    expect(lots.querySelector("a")).toHaveClass("max-sm:min-h-0");
    expect(categoryLinks(lots)).toEqual(hrefs(many));
  });
});

describe("home page", () => {
  it("lists database categories, including empty ones", async () => {
    const root = await toDom(await Home());
    const section = root.querySelector("#categories")!;

    expect(categoryLinks(section)).toEqual(hrefs([...originals, wallArt]));
  });

  it("uses the current name for the gift sets button", async () => {
    mocks.getAllCategories.mockResolvedValue([
      category("gift-sets", "Gift Boxes"),
    ]);
    const root = await toDom(await Home());
    expect(root).toHaveTextContent("Explore Gift Boxes");
  });

  it("has no broken category links when there are none", async () => {
    mocks.getAllCategories.mockResolvedValue([]);
    const root = await toDom(await Home());

    expect(categoryLinks(root)).toEqual([]);
    // The "Categories" menu link still has somewhere to go.
    expect(root.querySelector("#categories")).toHaveTextContent(
      "Our collections are being prepared",
    );
  });
});

describe("footer", () => {
  it("gets every database category from the storefront chrome", async () => {
    const root = await toDom(<StorefrontChrome>Page</StorefrontChrome>);
    expect(categoryLinks(root.querySelector("footer")!)).toEqual(
      hrefs([...originals, wallArt]),
    );
  });

  it("keeps the shop link when there are no categories", async () => {
    const root = await toDom(<SiteFooter categories={[]} />);
    const links = root.querySelectorAll('nav[aria-label="Shop"] a');

    expect([...links].map((link) => link.getAttribute("href"))).toEqual([
      "/products",
    ]);
  });

  it("uses two columns only for long lists", async () => {
    const few = await toDom(<SiteFooter categories={originals} />);
    const lots = await toDom(<SiteFooter categories={many} />);
    const shopList = 'nav[aria-label="Shop"] ul';

    expect(few.querySelector(shopList)).not.toHaveClass("grid-cols-2");
    expect(lots.querySelector(shopList)).toHaveClass("grid-cols-2");
    expect(categoryLinks(lots)).toEqual(hrefs(many));
  });
});

describe("search suggestions", () => {
  const search = async (q?: string) =>
    toDom(await SearchPage({ searchParams: Promise.resolve({ q }) }));

  it("suggests every database category when nothing matches", async () => {
    expect(categoryLinks(await search("zzz"))).toEqual(
      hrefs([...originals, wallArt]),
    );
  });

  it("hides the suggestion text when there are no categories", async () => {
    mocks.getAllCategories.mockResolvedValue([]);
    const root = await search("zzz");

    expect(root).toHaveTextContent("No results for");
    expect(root).not.toHaveTextContent("Or browse a collection");
  });

  it("does not load categories before a search", async () => {
    await search();
    expect(mocks.getAllCategories).not.toHaveBeenCalled();
  });
});

describe("product not-found page", () => {
  it("suggests every database category", async () => {
    const root = await toDom(await ProductNotFound());
    expect(categoryLinks(root)).toEqual(hrefs([...originals, wallArt]));
  });

  it("hides the suggestion text when there are no categories", async () => {
    mocks.getAllCategories.mockResolvedValue([]);
    const root = await toDom(await ProductNotFound());

    expect(root).toHaveTextContent("This piece is not available");
    expect(root).not.toHaveTextContent("Looking for a collection?");
  });
});

describe("category page for a new, empty category", () => {
  const props = (slug: string) => ({
    params: Promise.resolve({ slug }),
    searchParams: Promise.resolve({}),
  });

  it("shows its name, fallback description and empty message", async () => {
    mocks.getCategoryBySlug.mockResolvedValue(wallArt);
    const root = await toDom(await CategoryPage(props("wall-art")));

    expect(root.querySelector("h1")).toHaveTextContent("Wall Art");
    expect(root).toHaveTextContent(
      "Explore handmade pieces in Wall Art at Art Passion.",
    );
    expect(root).toHaveTextContent("More handmade pieces coming soon");
    // The chips are shop filters, so empty categories stay out of them.
    const chips = root.querySelector('nav[aria-label="Shop categories"]')!;
    expect(categoryLinks(chips)).toEqual([]);
  });

  it("has complete metadata, with the store image as a fallback", async () => {
    mocks.getCategoryBySlug.mockResolvedValue(wallArt);
    const metadata = await generateMetadata(props("wall-art"));

    expect(metadata).toMatchObject({
      title: "Wall Art",
      description: expect.stringContaining("handmade pieces in Wall Art"),
      alternates: { canonical: "/categories/wall-art" },
      openGraph: {
        title: "Wall Art | Art Passion",
        url: "/categories/wall-art",
        images: [{ url: "/og-image.png" }],
      },
    });
  });

  it("prefers a product photo for the sharing image", async () => {
    mocks.getCategoryBySlug.mockResolvedValue(wallArt);
    mocks.getPublishedProducts.mockResolvedValue([
      { images: [{ url: "https://example.test/photo.jpg" }] },
    ]);
    const metadata = await generateMetadata(props("wall-art"));

    expect(metadata.openGraph?.images).toEqual([
      { url: "https://example.test/photo.jpg", alt: "Wall Art" },
    ]);
  });

  it("returns not found for an unknown slug", async () => {
    mocks.getCategoryBySlug.mockResolvedValue(null);

    await expect(CategoryPage(props("missing"))).rejects.toThrow("NOT_FOUND");
    expect(await generateMetadata(props("missing"))).toMatchObject({
      robots: { index: false },
    });
  });
});
