import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { connection } from "next/server";
import { PageShell } from "@/components/content/PageShell";
import { CustomOrderForm } from "@/components/storefront/custom-order-form";
import { contentMetadata } from "@/lib/content/metadata";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = contentMetadata({
  title: "Request a custom order",
  description:
    "Ask Art Passion for a handmade piece made to your idea: names, colours, sizes and quantities for gifts, events and classrooms.",
  path: "/custom-order",
});
export const instant = false;

export default async function CustomOrderPage() {
  // A fresh key per visit lets the server recognise a repeated submission.
  await connection();
  const idempotencyKey = randomUUID();

  return (
    <PageShell
      title="Request a custom order"
      intro="Tell us what you have in mind and we will get back to you to talk it through. You can send the request here or on WhatsApp."
      wide
    >
      <CustomOrderForm
        giftWrapFee={siteConfig.giftWrapFee}
        idempotencyKey={idempotencyKey}
        whatsappNumber={siteConfig.whatsappNumber}
      />
    </PageShell>
  );
}
