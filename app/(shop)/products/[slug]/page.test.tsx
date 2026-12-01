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

import ProductPage from "@/app/(shop)/products/[slug]/page";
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
    "shows only the specific WhatsApp button and keeps email when %s",
    async (_label, stock) => {
      const root = await renderPage(stock);
      const links = root.querySelectorAll('a[href^="https://wa.me/"]');

      expect(links).toHaveLength(1);
      expect(links[0].textContent).toBe("Ask about this product on WhatsApp");
      expect(links[0].getAttribute("href")).toContain(
        "https://wa.me/923001234567?",
      );
      expect(root.textContent).toContain("Need help?");
      expect(
        root.querySelectorAll('a[href="mailto:hello@example.test"]'),
      ).toHaveLength(1);
      expect(root.textContent?.includes("Out of stock")).toBe(stock === 0);
    },
  );
});

describe("floating WhatsApp button", () => {
  async function renderFloat(pathname: string) {
    pathnameMock.mockReturnValue(pathname);
    const { renderToStaticMarkup } = await import("react-dom/server");
    return renderToStaticMarkup(
      <WhatsAppFloat href="https://wa.me/923001234567?text=Hi" />,
    );
  }

  it.each([
    "/products/felt-rose-kit",
    "/cart",
    "/checkout",
    "/contact",
    "/track-order",
  ])("is hidden on %s", async (pathname) => {
    expect(await renderFloat(pathname)).toBe("");
  });

  it.each(["/", "/products", "/payment-info"])(
    "is shown on %s",
    async (pathname) => {
      expect(await renderFloat(pathname)).toContain("Message us");
    },
  );
});
