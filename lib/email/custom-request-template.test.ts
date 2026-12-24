import { describe, expect, it } from "vitest";
import { buildOwnerCustomRequestEmail } from "@/lib/email/custom-request-template";

const request = {
  reference: "CR-2026-ABCDEF",
  createdAt: new Date("2026-12-03T05:00:00Z"),
  customerName: "Ayesha Khan",
  customerPhone: "+923001234567",
  customerEmail: null,
  itemIdea: "Felt name banner",
  quantity: 1,
  productType: null,
  baseProductTitle: null,
  theme: null,
  colours: [],
  coloursSize: "Pink, 60 cm",
  size: null,
  itemsInside: [],
  personalisation: null,
  ageRange: null,
  giftWrap: false,
  giftNote: null,
  neededBy: null,
  budget: null,
  notes: null,
};

describe("owner custom request email", () => {
  it("states how many photos were chosen, as a number only", () => {
    const message = buildOwnerCustomRequestEmail(request, {
      adminRequestUrl: "https://shop.test/admin/requests/r1",
      photosChosen: 2,
    });
    expect(message.text).toContain("Photos chosen: 2");
    expect(message.html).toContain("Photos chosen");
    expect(message.html).not.toMatch(/<img|cloudinary/i);
  });

  it("says 0 when no count is given", () => {
    const message = buildOwnerCustomRequestEmail(request, {
      adminRequestUrl: "https://shop.test/admin/requests/r1",
    });
    expect(message.text).toContain("Photos chosen: 0");
  });
});

describe("gift wrapping in the owner email", () => {
  it("says when gift wrapping was asked for and includes the message", () => {
    const message = buildOwnerCustomRequestEmail(
      { ...request, giftWrap: true, giftNote: "Love from <Ammi>" },
      { adminRequestUrl: "https://shop.test/admin/requests/r1" },
    );
    expect(message.text).toContain("Gift wrapping: Yes, add it to the quote");
    expect(message.text).toContain("Gift message: Love from <Ammi>");
    // HTML is escaped like every other customer field.
    expect(message.html).toContain("Love from &lt;Ammi&gt;");
  });

  it("says No and None when nothing was asked for", () => {
    const message = buildOwnerCustomRequestEmail(request, {
      adminRequestUrl: "https://shop.test/admin/requests/r1",
    });
    expect(message.text).toContain("Gift wrapping: No");
    expect(message.text).toContain("Gift message: None");
  });
});

describe("the customer's choices in the owner email", () => {
  const options = { adminRequestUrl: "https://shop.test/admin/requests/r1" };

  it("shows every choice, escaped", () => {
    const message = buildOwnerCustomRequestEmail(
      {
        ...request,
        productType: "Felt book",
        baseProductTitle: "Quiet Book",
        theme: "<b>Eid</b>",
        colours: ["Pink", "mint"],
        coloursSize: null,
        size: "Small",
        itemsInside: [{ name: "Letters", quantity: 4 }],
        personalisation: "Zara",
        ageRange: "3 to 5 years",
      },
      options,
    );
    for (const line of [
      "Product type: Felt book",
      "Starting from: Quiet Book",
      "Colours: Pink, mint",
      "Size: Small",
      "Items inside: 4 × Letters",
      "Name or message: Zara",
      "Child’s age range: 3 to 5 years",
    ]) {
      expect(message.text).toContain(line);
    }
    expect(message.html).toContain("&lt;b&gt;Eid&lt;/b&gt;");
    expect(message.html).not.toContain("<b>Eid");
  });

  it("keeps the old wording for older requests", () => {
    const message = buildOwnerCustomRequestEmail(request, options);
    expect(message.text).toContain("Colours / size: Pink, 60 cm");
    expect(message.text).not.toContain("Product type");
  });
});
