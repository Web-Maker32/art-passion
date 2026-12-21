import { beforeEach, describe, expect, it, vi } from "vitest";

const { getProductMock, pathnameMock } = vi.hoisted(() => {
  // siteConfig reads this once, when the page module is imported.
  process.env.CONTACT_EMAIL = "hello@example.test";
  return { getProductMock: vi.fn(), pathnameMock: vi.fn() };
});

vi.mock("@/lib/queries/products", () => ({
  getProductBySlug: getProductMock,
  getPublishedProductSlugs: vi.fn(async () => []),
  getRelatedProducts: vi.fn(async () => []),
}));
vi.mock("next/navigation", () => ({
  notFound: vi.fn(),
  usePathname: pathnameMock,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/actions/cart", () => ({ addToCart: vi.fn() }));
vi.mock("@/components/seo/JsonLd", () => ({ JsonLd: () => null }));
vi.mock("@/components/storefront/product-gallery", () => ({
  ProductGallery: () => null,
}));
vi.mock("@/components/storefront/product-grid", () => ({
  ProductGrid: () => null,
}));

import { notFound } from "next/navigation";
import ProductPage, {
  generateMetadata,
  generateStaticParams,
} from "@/app/(shop)/products/[slug]/page";
import { WhatsAppFloat } from "@/components/storefront/whatsapp-float";

const product = {
  id: "product-1",
  slug: "felt-rose-kit",
  title: "Felt Rose Kit",
  description: "A fictional kit.",
  shortDescription: null,
  type: "KIT",
  madeToOrder: false,
  leadTimeDays: 0,
  whatsIncluded: [],
  size: null,
  recommendedAge: null,
  safetyNote: null,
  materials: [],
  tags: [],
  images: [],
  category: { name: "Kits", slug: "kits" },
};

async function renderPage(stock: number) {
  getProductMock.mockResolvedValue({
    ...product,
    variants: [
      { id: "variant-1", sku: "SKU-1", label: "Large", price: 1800, stock },
    ],
  });
  const { renderToStaticMarkup } = await import("react-dom/server");
  const page = await ProductPage({
    params: Promise.resolve({ slug: product.slug }),
  });
  const root = document.createElement("div");
  root.innerHTML = renderToStaticMarkup(
    <>
      {page}
      <WhatsAppFloat href="https://wa.me/923001234567?text=Hi" />
    </>,
  );
  return root;
}

describe("product page contact options", () => {
  beforeEach(() => {
    pathnameMock.mockReturnValue(`/products/${product.slug}`);
  });

  it.each([
    ["in stock", 3],
    ["out of stock", 0],
  ])(
    "has one product WhatsApp button plus the float, and keeps email when %s",
    async (_label, stock) => {
      const root = await renderPage(stock);
      const links = [...root.querySelectorAll('a[href^="https://wa.me/"]')];
      const productLinks = links.filter(
        (link) => link.textContent === "Ask about this product on WhatsApp",
      );

      expect(productLinks).toHaveLength(1);
      expect(productLinks[0].getAttribute("href")).toContain(
        "https://wa.me/923001234567?",
      );
      // The float steps aside on its own when it would cover a control.
      expect(
        links.filter(
          (link) =>
            link.getAttribute("aria-label") === "Message us on WhatsApp",
        ),
      ).toHaveLength(1);
      expect(links).toHaveLength(2);
      expect(root.textContent).toContain("Need help?");
      expect(
        root.querySelectorAll('a[href="mailto:hello@example.test"]'),
      ).toHaveLength(1);
      expect(root.textContent?.includes("Out of stock")).toBe(stock === 0);
    },
  );
});

describe("product page metadata and 404", () => {
  const props = (slug: string) => ({ params: Promise.resolve({ slug }) });
  const withImages = (images: Array<{ url: string; alt: string }>) =>
    getProductMock.mockResolvedValue({ ...product, images, variants: [] });

  it("calls notFound() for an unknown product in generateMetadata", async () => {
    getProductMock.mockResolvedValue(null);
    vi.mocked(notFound).mockImplementationOnce(() => {
      throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
    });
    await expect(generateMetadata(props("does-not-exist"))).rejects.toThrow("404");
    expect(notFound).toHaveBeenCalled();
  });

  it("shares the first real photo with a large twitter card", async () => {
    withImages([
      { url: "https://placehold.co/600x600", alt: "demo" },
      { url: "https://example.test/rose.jpg", alt: "" },
    ]);
    const metadata = await generateMetadata(props(product.slug));

    expect(metadata.openGraph).toMatchObject({
      title: "Felt Rose Kit | Art Passion",
      url: "/products/felt-rose-kit",
      siteName: "Art Passion",
      locale: "en_PK",
      images: [{ url: "https://example.test/rose.jpg", alt: "Felt Rose Kit" }],
    });
    expect(metadata.twitter).toMatchObject({
      card: "summary_large_image",
      title: "Felt Rose Kit | Art Passion",
      description: "A fictional kit.",
      images: { url: "https://example.test/rose.jpg" },
    });
  });

  it("falls back to the store image without a real photo", async () => {
    withImages([{ url: "/placeholder.svg", alt: "" }]);
    const metadata = await generateMetadata(props(product.slug));

    expect(metadata.openGraph?.images).toEqual([
      expect.objectContaining({ url: "/og-image.png", width: 1200, height: 630 }),
    ]);
    expect(metadata.twitter).toMatchObject({ images: { url: "/og-image.png" } });
  });

  it("prerenders a placeholder when the catalogue is empty", async () => {
    expect(await generateStaticParams()).toEqual([{ slug: "__placeholder__" }]);
  });
});
