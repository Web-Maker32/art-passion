import { describe, expect, it } from "vitest";
import {
  buildCustomRequestWhatsAppMessage,
  customRequestLines,
  readItemsInside,
  type CustomRequestDetails,
} from "@/lib/custom-request-details";
import { formatPrice } from "@/lib/format";

/** A request sent before the form asked for a product type. */
const older: CustomRequestDetails = {
  productType: null,
  baseProductTitle: null,
  theme: null,
  itemIdea: "Felt name banner",
  colours: [],
  coloursSize: "Pink, 30 cm",
  size: null,
  itemsInside: [],
  personalisation: null,
  ageRange: null,
  quantity: 2,
  neededBy: new Date("2027-01-15T00:00:00Z"),
  budget: 2500,
  notes: null,
  giftWrap: false,
  giftNote: null,
};

describe("customRequestLines", () => {
  it("shows an older request with only the questions it was asked", () => {
    expect(customRequestLines(older)).toEqual([
      { label: "Idea", value: "Felt name banner" },
      { label: "Colours / size", value: "Pink, 30 cm" },
      { label: "Quantity", value: "2" },
      { label: "Budget", value: formatPrice(2500) },
      { label: "Needed by", value: "15 Jan 2027" },
      { label: "Notes", value: null },
    ]);
  });

  it("shows the new answers, and no old colours line, on a new request", () => {
    const lines = customRequestLines({
      ...older,
      productType: "Craft kit",
      coloursSize: null,
      colours: ["Red", "Gold"],
      itemsInside: [
        { name: "Felt sheet", quantity: 3 },
        { name: "Needle", quantity: 1 },
      ],
    });
    expect(lines).toEqual(
      expect.arrayContaining([
        { label: "Product type", value: "Craft kit" },
        { label: "Starting from", value: "From scratch" },
        { label: "Colours", value: "Red, Gold" },
        { label: "Items inside", value: "3 × Felt sheet\n1 × Needle" },
      ]),
    );
    expect(lines.map(({ label }) => label)).not.toContain("Colours / size");
  });
});

it("leaves unanswered questions out of the WhatsApp message", () => {
  const message = buildCustomRequestWhatsAppMessage("Ayesha", older, 200);
  expect(message).toContain("Name: Ayesha\nIdea: Felt name banner\n");
  expect(message).not.toMatch(/Notes:|Gift|Product type|null/);
});

describe("readItemsInside", () => {
  it("reads saved items", () => {
    const items = [{ name: "Felt sheet", quantity: 3 }];
    expect(readItemsInside(items)).toEqual(items);
  });

  it.each([
    ["nothing saved", null],
    ["text", "Felt sheet"],
    ["an item without a quantity", [{ name: "Felt sheet" }]],
    ["a zero quantity", [{ name: "Felt sheet", quantity: 0 }]],
  ])("reads %s as empty", (_name, value) => {
    expect(readItemsInside(value)).toEqual([]);
  });
});
