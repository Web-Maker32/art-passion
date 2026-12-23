import { describe, expect, it } from "vitest";
import {
  activeCustomisation,
  CUSTOMISATION_LIMITS,
  customisationChoicesSchema,
  customisationLines,
  customisationSetupSchema,
  emptyCustomisationChoices,
  emptyCustomisationSetup,
  publicCustomisationLines,
  readCustomisationChoices,
  readCustomisationSetup,
  readCustomisationSummary,
  resolveCustomisation,
  unpricedChoiceLines,
  type CustomisationChoices,
  type CustomisationSetup,
  type CustomisationSummary,
} from "@/lib/customisation";
import { formatPrice } from "@/lib/format";

const setup: CustomisationSetup = {
  colours: ["Red", "Sky blue"],
  items: [
    { name: "Cotton bag", removable: true, swaps: ["Gift box"] },
    { name: "Felt flower", removable: false, swaps: ["Felt star"] },
    { name: "Thread", removable: true, swaps: [] },
  ],
  extras: [
    { name: "Greeting card", price: 150 },
    { name: "Ribbon", price: 0 },
    { name: "Extra felt", price: 200 },
  ],
  noteLabel: "Name to add",
};

function choices(
  overrides: Partial<CustomisationChoices> = {},
): CustomisationChoices {
  return { ...emptyCustomisationChoices(), ...overrides };
}

const accepts = (value: unknown) =>
  customisationSetupSchema.safeParse(value).success;

describe("customisationSetupSchema", () => {
  it("accepts a full setup and tidies spaces in names", () => {
    expect(customisationSetupSchema.parse(setup)).toEqual(setup);
    expect(
      customisationSetupSchema.parse({ ...setup, colours: ["  Sky   blue "] })
        .colours,
    ).toEqual(["Sky blue"]);
  });

  it.each([
    ["colours", { colours: ["Red", " red "] }],
    [
      "items",
      {
        items: [
          { name: "Bag", removable: true, swaps: [] },
          { name: "BAG", removable: true, swaps: [] },
        ],
      },
    ],
    [
      "swaps",
      { items: [{ name: "Bag", removable: true, swaps: ["Box", "box"] }] },
    ],
    [
      "extras",
      {
        extras: [
          { name: "Card", price: 10 },
          { name: "card", price: 20 },
        ],
      },
    ],
  ])("refuses two %s with the same name, ignoring case", (_list, part) => {
    expect(accepts({ ...emptyCustomisationSetup(), ...part })).toBe(false);
  });

  it("refuses an item swapped for itself", () => {
    expect(
      accepts({
        ...setup,
        items: [{ name: "Bag", removable: true, swaps: ["bag"] }],
      }),
    ).toBe(false);
  });

  it("needs every item to be removable or to have a swap", () => {
    const item = (removable: boolean, swaps: string[]) =>
      accepts({ ...setup, items: [{ name: "Bag", removable, swaps }] });
    expect(item(false, [])).toBe(false);
    expect(item(true, [])).toBe(true);
    expect(item(false, ["Box"])).toBe(true);
  });

  it.each([
    [0, true],
    [150, true],
    [CUSTOMISATION_LIMITS.extraPrice, true],
    [-1, false],
    [10.5, false],
    [Number.NaN, false],
    [CUSTOMISATION_LIMITS.extraPrice + 1, false],
  ])("extra price %s is accepted: %s", (price, expected) => {
    expect(accepts({ ...setup, extras: [{ name: "Card", price }] })).toBe(
      expected,
    );
  });

  it("refuses empty, long and multi-line names", () => {
    for (const name of ["", "   ", "x".repeat(61), "Red\nBlue", "a\u202Eb"]) {
      expect(accepts({ ...setup, colours: [name] })).toBe(false);
    }
  });
});

describe("customisationChoicesSchema", () => {
  const parses = (value: unknown) =>
    customisationChoicesSchema.safeParse(value).success;

  it("refuses prices and other unknown keys at every level", () => {
    expect(parses(choices())).toBe(true);
    expect(parses({ ...choices(), price: 1 })).toBe(false);
    expect(
      parses({ ...choices(), items: [{ name: "Bag", swap: null, price: 0 }] }),
    ).toBe(false);
    expect(parses({ ...choices(), extras: [{ name: "Card", price: 0 }] })).toBe(
      false,
    );
  });

  it.each([
    ["a line break", "Ali\nKhan"],
    ["a tab", "Ali\tKhan"],
    ["a null character", "Ali\u0000Khan"],
    ["a line separator", "Ali\u2028Khan"],
    ["a direction override", "Ali\u202EKhan"],
    ["a direction isolate", "Ali\u2066Khan"],
  ])("refuses %s in the note", (_name, note) => {
    expect(parses(choices({ note }))).toBe(false);
  });

  it("limits the note, names and list sizes", () => {
    expect(parses(choices({ note: "x".repeat(100) }))).toBe(true);
    expect(parses(choices({ note: "x".repeat(101) }))).toBe(false);
    expect(parses(choices({ colour: "x".repeat(61) }))).toBe(false);
    expect(
      parses(
        choices({
          extras: Array.from(
            { length: CUSTOMISATION_LIMITS.extras + 1 },
            (_, index) => `Extra ${index}`,
          ),
        }),
      ),
    ).toBe(false);
  });

  it("accepts Urdu text and keeps it as written", () => {
    const note = "عائشہ کے لیے";
    expect(customisationChoicesSchema.parse(choices({ note })).note).toBe(
      note.normalize("NFC"),
    );
  });
});

describe("resolveCustomisation", () => {
  it("adds the setup's extra prices to the base price", () => {
    const resolved = resolveCustomisation(
      setup,
      choices({ extras: ["Greeting card", "Ribbon", "Extra felt"] }),
      1800,
    );
    expect(resolved?.unitPrice).toBe(1800 + 150 + 0 + 200);
    expect(resolved?.summary).toMatchObject({
      basePrice: 1800,
      extras: setup.extras,
    });
  });

  it("does not change the price for a colour, removal, swap or note", () => {
    expect(
      resolveCustomisation(
        setup,
        choices({
          colour: "Red",
          items: [
            { name: "Cotton bag", swap: null },
            { name: "Felt flower", swap: "Felt star" },
          ],
          note: "Ali",
        }),
        1800,
      )?.unitPrice,
    ).toBe(1800);
  });

  it("returns the choices in the product's order", () => {
    const one = resolveCustomisation(
      setup,
      choices({
        items: [
          { name: "Thread", swap: null },
          { name: "Cotton bag", swap: "Gift box" },
        ],
        extras: ["Extra felt", "Greeting card"],
      }),
      1800,
    );
    expect(one?.choices.items.map(({ name }) => name)).toEqual([
      "Cotton bag",
      "Thread",
    ]);
    expect(one?.choices.extras).toEqual(["Greeting card", "Extra felt"]);
  });

  it.each<[string, Partial<CustomisationChoices>]>([
    ["an unknown colour", { colour: "Green" }],
    ["an unknown item", { items: [{ name: "Box", swap: null }] }],
    ["an unknown extra", { extras: ["Gold leaf"] }],
    ["a repeated extra", { extras: ["Ribbon", "Ribbon"] }],
    [
      "a repeated item",
      {
        items: [
          { name: "Cotton bag", swap: null },
          { name: "Cotton bag", swap: "Gift box" },
        ],
      },
    ],
    [
      "leaving out an item that must stay",
      { items: [{ name: "Felt flower", swap: null }] },
    ],
    [
      "a swap that is not offered",
      { items: [{ name: "Cotton bag", swap: "Felt star" }] },
    ],
  ])("returns null for %s", (_name, part) => {
    expect(resolveCustomisation(setup, choices(part), 1800)).toBeNull();
  });

  it("returns null for a note when the product offers none", () => {
    expect(
      resolveCustomisation(
        { ...setup, noteLabel: "" },
        choices({ note: "Ali" }),
        1800,
      ),
    ).toBeNull();
  });

  it("returns null when the product cannot be customised", () => {
    expect(
      resolveCustomisation(null, choices({ colour: "Red" }), 1800),
    ).toBeNull();
  });
});

describe("reading saved data", () => {
  it.each([null, undefined, "text", 5, [], {}, { basePrice: 1.5 }])(
    "gives null choices and summary for %j",
    (value) => {
      expect(readCustomisationChoices(value)).toBeNull();
      expect(readCustomisationSummary(value)).toBeNull();
      expect(readCustomisationSetup(value)).toEqual(emptyCustomisationSetup());
    },
  );

  it("reads back what was saved as JSON", () => {
    const resolved = resolveCustomisation(
      setup,
      choices({ colour: "Red", extras: ["Greeting card"], note: "Ali" }),
      1800,
    )!;
    const stored = JSON.parse(JSON.stringify(resolved));
    expect(readCustomisationChoices(stored.choices)).toEqual(resolved.choices);
    expect(readCustomisationSummary(stored.summary)).toEqual(resolved.summary);
  });

  it("keeps customising off unless it is switched on with options", () => {
    expect(activeCustomisation({})).toBeNull();
    expect(activeCustomisation({ customisation: setup })).toBeNull();
    expect(
      activeCustomisation({ customisable: false, customisation: setup }),
    ).toBeNull();
    expect(
      activeCustomisation({ customisable: true, customisation: null }),
    ).toBeNull();
    expect(
      activeCustomisation({ customisable: true, customisation: setup }),
    ).toEqual(setup);
  });
});

describe("display lines", () => {
  const summary: CustomisationSummary = {
    basePrice: 1800,
    colour: "Red",
    items: [
      { name: "Thread", swap: null },
      { name: "Cotton bag", swap: "Gift box" },
    ],
    extras: [
      { name: "Greeting card", price: 150 },
      { name: "Ribbon", price: 0 },
    ],
    note: { label: "Name to add", text: "Secret Ayesha" },
  };
  const withoutNote = [
    { label: "Colour", value: "Red" },
    { label: "Leave out", value: "Thread" },
    { label: "Swap", value: "Gift box instead of Cotton bag" },
    { label: "Extra", value: `Greeting card (+${formatPrice(150)})` },
    { label: "Extra", value: "Ribbon (free)" },
  ];

  it("writes one line per choice", () => {
    expect(customisationLines(summary)).toEqual([
      ...withoutNote,
      { label: "Name to add", value: "Secret Ayesha" },
    ]);
  });

  it("never puts the note's words in the public lines", () => {
    const lines = publicCustomisationLines(summary);
    expect(lines).toEqual([
      ...withoutNote,
      { label: "Personal note", value: "Added" },
    ]);
    expect(JSON.stringify(lines)).not.toContain("Secret Ayesha");
    expect(publicCustomisationLines({ ...summary, note: null })).toEqual(
      withoutNote,
    );
  });

  it("writes nothing for a standard item or older order", () => {
    expect(customisationLines(null)).toEqual([]);
    expect(publicCustomisationLines(null)).toEqual([]);
    expect(unpricedChoiceLines(null)).toEqual([]);
  });

  it("shows no price for choices that are no longer offered", () => {
    expect(
      unpricedChoiceLines(choices({ extras: ["Greeting card"], note: "Ali" })),
    ).toEqual([
      { label: "Extra", value: "Greeting card" },
      { label: "Note", value: "Ali" },
    ]);
  });
});

describe("hidden characters", () => {
  const note = (text: string) =>
    customisationChoicesSchema.safeParse({
      ...emptyCustomisationChoices(),
      note: text,
    });

  it("drops characters nobody can see, so equal-looking notes are equal", () => {
    expect(note("\u200BAyesha\u200F \uFEFFKhan").data?.note).toBe(
      "Ayesha Khan",
    );
    expect(note("\u200B\u200D").data?.note).toBe("");
  });

  it("keeps the joiner that Urdu words need", () => {
    expect(note("\u0645\u06CC\u200C\u0634").data?.note).toBe(
      "\u0645\u06CC\u200C\u0634",
    );
  });

  it("refuses direction overrides and broken characters", () => {
    expect(note("a\u202Eb").success).toBe(false);
    expect(note("a\uD800b").success).toBe(false);
  });
});
