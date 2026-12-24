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
import {
  exchangePolicySections,
  exchangesIntro,
  legalLastUpdated,
  legalLastUpdatedIso,
  ownerApprovedPolicyText,
  plainPolicyText,
  policyContactText,
  policyText,
  privacyPolicyIntro,
  privacyPolicySections,
  type PolicySection,
} from "@/lib/content/legal";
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

function sectionText(sections: PolicySection[]): string {
  return sections
    .flatMap((section) => [
      section.heading,
      ...section.blocks.flatMap((block) =>
        block.type === "list" ? block.items : [block.text],
      ),
    ])
    .map(plainPolicyText)
    .join("\n");
}

const privacyText = sectionText(privacyPolicySections());
const exchangeText = sectionText(exchangePolicySections);

const allPolicyText = [
  policyText.dispatch(),
  ...Object.values(policyText).flatMap((v) =>
    typeof v === "string" ? [v] : [],
  ),
  ...faqItems.map((item) => item.answer),
  contactDetails.responseTime,
].join("\n");

describe("owner's final policy document (re-approved 24 December 2026)", () => {
  it("is approved by the owner and dated 24 December 2026", () => {
    expect(ownerApprovedPolicyText).toBe(true);
    expect(legalLastUpdated).toBe("24 December 2026");
    expect(legalLastUpdatedIso).toBe("2026-12-24");
  });

  it("tells shoppers about the visitor statistics", () => {
    expect(privacyText).toContain(
      'our website host, Vercel, counts page visits and measures how fast pages load, without using cookies. It receives the page address (with order numbers and anything after a "?" removed), the time, the site you came from, your approximate location (country, region and city), your device, browser and connection type, page speed details, and a visitor number that changes every 24 hours. We do not use this to find out who you are.',
    );
  });

  it("describes customer accounts in the owner's words", () => {
    expect(policyText.cookies).toContain(
      "If you create an account and log in, a cookie keeps you logged in until you log out.",
    );
    expect(privacyText).toContain(
      "If you create an account, we also keep your email address, your saved name, phone number and address, and a scrambled (hashed) copy of your password if you set one. We cannot see your password.",
    );
    expect(privacyText).toContain(
      "If you use Continue with Google, we receive your name and email address from Google, and an account number that lets us recognise you next time. We do not receive your Google password or anything else from your Google account.",
    );
    expect(privacyText).toContain(
      "Google: if you use Continue with Google, Google knows you logged in to our shop, under its own privacy policy.",
    );
    expect(policyText.cookies).toContain(
      "If you use Continue with Google, another cookie keeps that sign-in secure for up to 10 minutes.",
    );
    expect(privacyText).toContain("delete your account (from My account).");
    expect(privacyText).toContain(
      "If you delete your account, we still keep your order records for 6 months.",
    );
    // The owner asked for no lifetime in the account cookie line.
    expect(policyText.cookies).not.toMatch(/logged in for/);
  });

  it("uses the privacy policy headings in order", () => {
    expect(privacyPolicySections().map((s) => s.heading)).toEqual([
      "Who we are",
      "What we collect",
      "Why we use it",
      "Who we share it with",
      "Cookies",
      "How long we keep it",
      "Your choices",
      "Children",
      "Changes to this policy",
    ]);
    expect(privacyPolicyIntro).toBe(
      "This policy explains what information Art Passion collects when you shop with us, why we need it, who sees it and how long we keep it.",
    );
  });

  it("uses the exchanges and refunds headings in order", () => {
    expect(exchangePolicySections.map((s) => s.heading)).toEqual([
      "Exchanges",
      "Wrong items",
      "Custom orders",
      "Items that become unavailable",
      "Refunds",
      "Gift wrapping",
      "Cash on delivery",
      "Orders from outside Pakistan",
    ]);
    expect(exchangesIntro).toBe(
      "Every Art Passion item is made by hand and checked by hand before it is packed. Before we send your order, we send you a photo of your item on WhatsApp or by email. We do not accept returns. We only exchange items, within 7 days of delivery, and we always put right our own mistakes.",
    );
  });

  it("keeps the document's key sentences word for word", () => {
    for (const sentence of [
      "We never ask for card details, and we never ask for your Easypaisa PIN, password or one-time code. Never share these with anyone.",
      "your name, phone number and address go to our courier, PostEx, so they can deliver your parcel.",
      "Some of them keep data on servers outside Pakistan.",
      "Orders: 6 months, for accounts and tax.",
      "Custom requests we do not accept, and their photos: up to 12 months. We delete them, photos included, whenever you ask.",
      "We do not send advertising or newsletters unless you ask us to.",
      "If this policy changes, we update the date at the top of this page.",
    ]) {
      expect(privacyText).toContain(sentence);
    }
    for (const sentence of [
      "The item must be unused and in its original packing.",
      "Message us before you send anything back. Parcels sent without contacting us first may not be accepted.",
      "You can cancel a custom order before work starts, and your advance is refunded in full.",
      "Because everything is handmade, small differences in colour, stitching, shape or finish are normal. They are not faults.",
      "Delivery charges are not refunded once an order has been sent. Gift wrapping charges are refunded.",
    ]) {
      expect(exchangeText).toContain(sentence);
    }
  });

  it("hides contact details that are still owner TODOs", () => {
    // vitest.setup.ts leaves the email and city unset.
    expect(privacyText).not.toContain("TODO");
    expect(policyContactText()).not.toContain("TODO");
    expect(policyContactText()).toMatch(/We reply within 2 working days\.$/);
  });
});

describe("policy wording", () => {
  it("states the 12-month limit for unaccepted custom requests and their photos", () => {
    expect(policyText.records).toContain(
      "Custom requests we do not accept, and their photos: up to 12 months. We delete them, photos included, whenever you ask.",
    );
    expect(policyText.records).not.toMatch(/unless they are still needed/);
  });

  it("says where tracking is shown and that WhatsApp is optional", () => {
    expect(policyText.dispatch()).toContain(
      "Tracking details are shown on the Track order page and can also be sent to you on WhatsApp.",
    );
    expect(policyText.dispatch()).not.toContain("When tracking is available");
    for (const page of [
      "app/(shop)/shipping-and-returns/page.tsx",
      "app/(shop)/terms/page.tsx",
    ]) {
      expect(read(page)).toContain("{policyText.dispatch()}");
    }
    expect(read("app/(shop)/terms/page.tsx")).toContain("{policyText.refunds}");
    const delivery = faqItems.find((item) => item.answer === policyText.dispatch());
    expect(delivery).toBeDefined();
  });

  it("offers exchanges only and says plainly that returns are not accepted", () => {
    expect(policyText.exchanges).toMatch(/^We do not accept returns\./);
    expect(policyText.exchanges).toContain("within 7 days of delivery");
    expect(policyText.exchanges).toContain(
      "If you choose to exchange an item, you pay the delivery.",
    );
  });

  it("says that Customise choices are saved from the cart onwards", () => {
    expect(sectionText(privacyPolicySections())).toContain(
      "If you add a customised item to your cart, we save your choices, including any name or note, before you order.",
    );
  });

  it("says what a custom order request collects, in the approved words", () => {
    expect(sectionText(privacyPolicySections())).toContain(
      "When you send a custom order request, we also collect what you tell us about it: product type, theme, idea, quantity, colours, size, items inside, any name or message, date, budget, notes and up to 3 photos. You can choose a child's age range so we can make the item suitable. We do not ask for a date of birth. Hidden details in photos, such as location, are removed when they are saved.",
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
      "Refunds apply only to an advance for a custom order cancelled before work starts and to gift wrapping charges. We send refunds to your Easypaisa account within 7 days. Please tell us the Easypaisa number and account name the refund should go to. Delivery charges are not refunded once an order has been sent. Gift wrapping charges are refunded.",
    );
    // Only the refund, custom-order and unavailable-item rules talk about refunds.
    const withoutRefundRules = allPolicyText
      .replaceAll(policyText.refunds, "")
      .replaceAll(policyText.customItems, "")
      .replaceAll(policyText.unavailableItems, "");
    expect(withoutRefundRules).not.toMatch(/refund/i);
  });

  it("offers a replacement and no refund for unavailable items", () => {
    expect(policyText.unavailableItems).toBe(
      "If an item you ordered becomes unavailable, we will contact you to agree on a replacement. We do not give refunds for unavailable items.",
    );
    const terms = read("app/(shop)/terms/page.tsx");
    expect(terms).toContain("{policyText.unavailableItems}");
    expect(terms).not.toContain("replacement or a refund");
    const faq = faqItems.find(
      (item) => item.question === "How do I place an order?",
    );
    expect(faq?.answer).toContain(policyText.unavailableItems);
  });

  it("has the shop pay both ways for a wrong item, within 7 days", () => {
    expect(policyText.wrongItem).toBe(
      "If we send the wrong item, message us within 7 days of delivery with your order number. We will exchange it and pay delivery both ways.",
    );
    const faq = faqItems.find(
      (item) => item.question === "Can I exchange an item?",
    );
    expect(faq?.answer).toContain(policyText.wrongItem);
  });

  it("prices gift wrapping per order from the checkout setting", () => {
    expect(policyText.giftWrapping).toBe(
      `Gift wrapping costs ${formatPrice(siteConfig.giftWrapFee)} per order. Choose it at checkout, or on the custom order form, where it is added to the price we agree.`,
    );
    expect(siteConfig.giftWrapFee).toBe(100);
    // Gift wrapping is chosen at checkout, not arranged by message.
    expect(policyText.giftWrapping).not.toMatch(
      /message us on WhatsApp before ordering|not a checkout option/i,
    );
    const faq = faqItems.find((item) => /gift wrapping/i.test(item.question));
    expect(faq?.answer).toBe(policyText.giftWrapping);
  });

  it("keeps the rules carried over from the 7 December draft", () => {
    expect(policyText.exchanges).toContain(
      "Personalised items cannot be exchanged, unless we sent the wrong item. This covers custom orders and any product you changed with Customise. An item that does not match the choices on your order counts as a wrong item.",
    );
    expect(policyText.exchanges).toContain("unused and in its original packing");
    expect(policyText.customItems).toContain(
      "Once work has started, the order cannot be cancelled or refunded.",
    );
    expect(policyText.dispatch()).toContain(
      "Before we send your order, we send you a photo of your item on WhatsApp or by email.",
    );
    expect(policyText.cashOnDelivery).toBe(
      "Cash on delivery is not a checkout option. To arrange it, contact us on WhatsApp or by email before you order.",
    );
    const terms = read("app/(shop)/terms/page.tsx");
    expect(terms).toContain("{policyText.cashOnDelivery}");
    expect(terms).toContain("{policyText.outsidePakistan}");
    expect(exchangeText).toContain(policyText.outsidePakistan);
    expect(exchangeText).toContain(policyText.cashOnDelivery);
    expect(privacyText).toContain(policyText.children);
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
    // The shopper-facing policy covers the cart and order cookies and the
    // theme choice. The admin session cookie and admin menu setting only
    // touch the owner, so the owner's final text leaves them out.
    expect(policyText.cookies).toContain("Each lasts up to 30 days.");
    expect(policyText.cookies).toContain(
      "Your browser also remembers whether you chose the light or dark theme, and if you close the welcome popup, it remembers that for 7 days",
    );
    expect(policyText.cookies).toContain(
      "We do not use advertising or tracking cookies.",
    );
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
    // Plus the customer login cookie, the short Google sign-in cookie and the
    // welcome popup, which keeps "hidden until" in local storage for 7 days.
    expect(writers).toEqual([
      "components/admin/admin-sidebar.tsx",
      "components/storefront/welcome-login-dialog.tsx",
      "lib/admin-session.ts",
      "lib/cart.ts",
      "lib/customer-google.ts",
      "lib/customer-session.ts",
      "lib/order-access.ts",
    ]);
  });
});

describe("launch blockers stay visible", () => {
  it("marks the policy approval done on the launch checklist once approved", () => {
    expect(ownerApprovedPolicyText).toBe(true);
    const review = buildLaunchChecklist(0).find(
      (item) => item.id === "legal-review",
    );
    expect(review).toEqual({
      id: "legal-review",
      label:
        "Owner has read and approved the policy text. This is not legal advice.",
      done: true,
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
      read("app/(shop)/terms/page.tsx") +
      read("app/(shop)/shipping-and-returns/page.tsx");
    expect(pages).not.toMatch(/refundRule|shopErrorExchangeDelivery/);
  });

  it("removes the unavailable-item and legal-review notes from the pages", () => {
    const pages =
      read("app/(shop)/terms/page.tsx") +
      read("app/(shop)/privacy-policy/page.tsx");
    expect(pages).not.toMatch(/ownerPolicyPlaceholders|legalReviewNote/);
  });
});

describe("storefront pages and emails", () => {
  it("never mention a returns policy, return delivery or a 3-day limit", () => {
    const files = [
      ...sourceFiles(path.join(process.cwd(), "app/(shop)")),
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
    const about = read("app/(shop)/about/page.tsx");
    expect(about).not.toMatch(
      /feltSwatches|aboutPhoto|ownerPolicyPlaceholders/,
    );
    // The only image is the existing emblem in the hero.
    expect(about.match(/<Image\b/g)).toHaveLength(1);
  });
});
