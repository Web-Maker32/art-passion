import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { connection } from "next/server";
import { PageShell } from "@/components/content/PageShell";
import {
  CustomOrderForm,
  type BaseProduct,
} from "@/components/storefront/custom-order-form";
import { contentMetadata } from "@/lib/content/metadata";
import { getCustomOrderOptions } from "@/lib/custom-request-options";
import type { CustomOrderOptions } from "@/lib/custom-request-options-schema";
import { logger } from "@/lib/logger";
import { getPublishedProducts } from "@/lib/queries/products";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = contentMetadata({
  title: "Request a custom order",
  description:
    "Ask Art Passion for a handmade piece made to your idea: names, colours, sizes and quantities for gifts, events and classrooms.",
  path: "/custom-order",
});
export const instant = false;

/**
 * The form still works without its lists: customers type their own words. So a
 * database problem here must not take the page down.
 */
async function loadChoices(): Promise<{
  options: CustomOrderOptions;
  products: BaseProduct[];
}> {
  try {
    const [options, products] = await Promise.all([
      getCustomOrderOptions(),
      getPublishedProducts(),
    ]);
    return {
      options,
      products: products.map(({ slug, title }) => ({ slug, title })),
    };
  } catch {
    logger.warn("custom_order_options_unavailable");
    return {
      options: { productTypes: [], themes: [], colours: [], sizes: [] },
      products: [],
    };
  }
}

export default async function CustomOrderPage() {
  // A fresh key per visit lets the server recognise a repeated submission.
  await connection();
  const idempotencyKey = randomUUID();
  const { options, products } = await loadChoices();

  return (
    <PageShell
      title="Request a custom order"
      intro="Tell us what you have in mind in four short steps. We will get back to you to talk it through and agree the price."
      wide
    >
      <CustomOrderForm
        giftWrapFee={siteConfig.giftWrapFee}
        idempotencyKey={idempotencyKey}
        options={options}
        products={products}
        whatsappNumber={siteConfig.whatsappNumber}
      />
    </PageShell>
  );
}
