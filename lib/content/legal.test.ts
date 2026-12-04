// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

// The launch checklist lives beside server-only dashboard queries; only its
// pure checklist function is used here.
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ prisma: {} }));
vi.mock("@/lib/queries/admin-products", () => ({}));

import { contactDetails, faqItems } from "@/lib/content/faq";
import { ownerApprovedPolicyText, policyText } from "@/lib/content/legal";
import { formatPrice } from "@/lib/format";
import { buildLaunchChecklist } from "@/lib/queries/admin-dashboard";
import { siteConfig } from "@/lib/site-config";

function read(file: string): string {
  return fs.readFileSync(path.join(process.cwd(), file), "utf8");
}

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(entry.name) && !entry.name.includes(".test.")
      ? [full]
      : [];
  });
}

const allPolicyText = [
  policyText.dispatch(),
  ...Object.values(policyText).flatMap((v) =>
    typeof v === "string" ? [v] : [],
  ),
  ...faqItems.map((item) => item.answer),
  contactDetails.responseTime,
].join("\n");

describe("policy wording", () => {
  it("states the 12-month limit for unaccepted custom requests and their photos", () => {
    expect(policyText.records).toContain(
      "We keep unaccepted custom requests and their photos for up to 12 months, and we delete them on request.",
    );
    expect(policyText.records).not.toMatch(/unless they are still needed/);
    expect(read("app/(info)/privacy-policy/page.tsx")).toContain(
      "{policyText.records}",
    );
  });

  it("says where tracking is shown and that WhatsApp is optional", () => {
    expect(policyText.dispatch()).toContain(
      "Tracking details are shown on the Track order page and can also be sent to you on WhatsApp.",
    );
    expect(policyText.dispatch()).not.toContain("When tracking is available");
    for (const page of [
      "app/(info)/shipping-and-returns/page.tsx",
      "app/(info)/terms/page.tsx",
    ]) {
      expect(read(page)).toContain("{policyText.dispatch()}");
      expect(read(page)).toContain("{policyText.refunds}");
    }
    const delivery = faqItems.find((item) => item.answer === policyText.dispatch());
    expect(delivery).toBeDefined();
  });

  it("offers exchanges only and says plainly that returns are not accepted", () => {
    expect(policyText.exchanges).toMatch(/^We do not accept returns\./);
    expect(policyText.exchanges).toContain("within 7 days of delivery");
    expect(policyText.exchanges).toContain(
      "The customer pays delivery for an exchange.",
    );
  });

  it("has no return window, return delivery or 3-day damage limit anywhere", () => {
    const withoutTheNoReturnsLine = allPolicyText.replaceAll(
      "We do not accept returns.",
      "",
    );
    expect(withoutTheNoReturnsLine).not.toMatch(/\breturn(s|ed)?\b/i);
    // "3 days" is still right for the admin cookie; the damage limit is gone.
    expect(allPolicyText).not.toMatch(/within (3|three) days/i);
    expect(allPolicyText).not.toMatch(/damaged/i);
  });

  it("states the confirmed refund rule and nothing wider", () => {
    expect(policyText.refunds).toBe(
      "If we ask for an advance payment on a custom order, it is refundable only if the order is cancelled before work starts. Refunds are sent by Easypaisa within 7 days.",
    );
    const withoutRefundRules = allPolicyText
      .replaceAll(policyText.refunds, "")
      .replaceAll(policyText.unavailableItems, "");
    expect(withoutRefundRules).not.toMatch(/refund/i);
  });

  it("offers a replacement and no refund for unavailable items", () => {
    expect(policyText.unavailableItems).toBe(
      "If an item becomes unavailable, we will contact you to agree on a replacement. We do not offer refunds for unavailable items.",
    );
    const terms = read("app/(info)/terms/page.tsx");
    expect(terms).toContain("{policyText.unavailableItems}");
    expect(terms).not.toContain("replacement or a refund");
    const faq = faqItems.find(
      (item) => item.question === "How do I place an order?",
    );
    expect(faq?.answer).toContain(policyText.unavailableItems);
  });

  it("has the shop pay both ways for a wrong item, within 7 days", () => {
    expect(policyText.wrongItem).toBe(
      "If we send the wrong item, contact us within 7 days of delivery with your order number. We will exchange it and pay delivery both ways.",
    );
    const faq = faqItems.find(
      (item) => item.question === "Can I exchange an item?",
    );
    expect(faq?.answer).toContain(policyText.wrongItem);
  });

  it("prices gift wrapping per order from the checkout setting", () => {
    expect(policyText.giftWrapping).toBe(
      `Gift wrapping costs ${formatPrice(siteConfig.giftWrapFee)} per order. Choose it at checkout.`,
    );
    expect(siteConfig.giftWrapFee).toBe(100);
    expect(allPolicyText).not.toMatch(
      /message us on WhatsApp before ordering|not a checkout option/i,
    );
    const faq = faqItems.find((item) => /gift wrapping/i.test(item.question));
    expect(faq?.answer).toBe(policyText.giftWrapping);
  });

  it("uses one response time on the FAQ-backed contact page", () => {
    expect(contactDetails.responseTime).toBe(
      "We usually reply within 2 working days.",
    );
  });

  it("leaves no owner TODO in the published answers", () => {
    expect(allPolicyText).not.toContain("TODO(owner)");
  });
});

describe("shop city in the dispatch text", () => {
  afterEach(() => {
    vi.doUnmock("@/lib/site-config");
    vi.resetModules();
  });

  async function dispatchWithCity(city: string) {
    vi.resetModules();
    vi.doMock("@/lib/site-config", async (importOriginal) => {
      const actual = await importOriginal<typeof import("@/lib/site-config")>();
      return { ...actual, siteConfig: { ...actual.siteConfig, city } };
    });
    const { policyText: fresh } = await import("@/lib/content/legal");
    return fresh.dispatch();
  }

  it("names the shop city when it is set", async () => {
    expect(await dispatchWithCity("Lahore")).toContain(
      "2–4 working days in Lahore and 4–7 working days elsewhere in Pakistan",
    );
  });

  it("falls back to plain words while the city is still an owner TODO", async () => {
    const text = await dispatchWithCity("TODO(owner): add the shop city");
    expect(text).toContain("in the shop's city");
    expect(text).not.toContain("TODO");
  });
});

describe("cookie text matches the code", () => {
  it("states the cart, order and admin cookie lifetimes the code sets", () => {
    expect(read("lib/cart.ts")).toMatch(
      /const cartCookieMaxAge = 60 \* 60 \* 24 \* 30;/,
    );
    expect(read("lib/order-access.ts")).toMatch(
      /export const ORDER_LINK_LIFETIME_DAYS = 30;/,
    );
    expect(read("lib/admin-session.ts")).toMatch(
      /export const adminSessionTtlMs = 1000 \* 60 \* 60 \* 24 \* 3;/,
    );
    expect(policyText.cookies).toContain("Each lasts up to 30 days.");
    expect(policyText.cookies).toContain("lasts up to 3 days");
    expect(policyText.cookies).toContain("whether the admin menu is collapsed");
  });

  it("names every place the code writes a cookie or local storage", () => {
    const writers = sourceFiles(path.join(process.cwd(), "lib"))
      .concat(sourceFiles(path.join(process.cwd(), "app")))
      .concat(sourceFiles(path.join(process.cwd(), "components")))
      .concat(sourceFiles(path.join(process.cwd(), "actions")))
      .filter((file) =>
        /cookies\(\)|document\.cookie|localStorage/.test(
          fs.readFileSync(file, "utf8"),
        ),
      )
      .map((file) => path.relative(process.cwd(), file).replaceAll("\\", "/"))
      .sort();
    // Cart, order link and admin session. The theme uses next-themes, which
    // keeps its choice in local storage and sets no cookie. The admin sidebar
    // keeps its collapsed/expanded choice in local storage.
    expect(writers).toEqual([
      "components/admin/admin-sidebar.tsx",
      "lib/admin-session.ts",
      "lib/cart.ts",
      "lib/order-access.ts",
    ]);
  });
});

describe("launch blockers stay visible", () => {
  it("keeps the owner approval of the policy text unticked", () => {
    expect(ownerApprovedPolicyText).toBe(false);
    const review = buildLaunchChecklist(0).find(
      (item) => item.id === "legal-review",
    );
    expect(review).toEqual({
      id: "legal-review",
      label:
        "Owner has read and approved the policy text. This is not legal advice.",
      done: false,
    });
  });

  it("no longer blocks on the unavailable-item rule", () => {
    const checklist = buildLaunchChecklist(0);
    expect(checklist.map((item) => item.id)).not.toContain(
      "unavailable-items",
    );
    expect(checklist.map((item) => item.label).join(" | ")).not.toMatch(
      /unavailable/i,
    );
    // The policy copy itself has no owner TODO left.
    expect(checklist.find((item) => item.id === "content")?.done).toBe(true);
  });

  it("no longer blocks on the refund rule or wrong-item delivery", () => {
    const labels = buildLaunchChecklist(0)
      .map((item) => item.label)
      .join(" | ");
    expect(labels).not.toMatch(/refund rule|wrong item/i);
    const pages =
      read("app/(info)/terms/page.tsx") +
      read("app/(info)/shipping-and-returns/page.tsx");
    expect(pages).not.toMatch(/refundRule|shopErrorExchangeDelivery/);
  });

  it("removes the unavailable-item and legal-review notes from the pages", () => {
    const pages =
      read("app/(info)/terms/page.tsx") +
      read("app/(info)/privacy-policy/page.tsx");
    expect(pages).not.toMatch(/ownerPolicyPlaceholders|legalReviewNote/);
  });
});

describe("storefront pages and emails", () => {
  it("never mention a returns policy, return delivery or a 3-day limit", () => {
    const files = [
      ...sourceFiles(path.join(process.cwd(), "app/(info)")),
      ...sourceFiles(path.join(process.cwd(), "app/(shop)")),
      ...sourceFiles(path.join(process.cwd(), "components/storefront")),
      ...sourceFiles(path.join(process.cwd(), "lib/email")),
    ];
    const offending = files
      .filter((file) =>
        /returns? policy|return delivery|shipping and returns|within 3 days/i.test(
          fs.readFileSync(file, "utf8"),
        ),
      )
      .map((file) => path.relative(process.cwd(), file));
    expect(offending).toEqual([]);
  });

  it("removes the About page photo placeholder and adds no image for it", () => {
    const about = read("app/(info)/about/page.tsx");
    expect(about).not.toMatch(
      /feltSwatches|aboutPhoto|ownerPolicyPlaceholders/,
    );
    // The only image is the existing emblem in the hero.
    expect(about.match(/<Image\b/g)).toHaveLength(1);
  });
});
