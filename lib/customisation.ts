import { z } from "zod";
import { formatPrice } from "@/lib/format";

/**
 * "Customise (optional)" on a product: the setup the admin saves, the choices a
 * customer sends, and the copy kept on an order.
 *
 * Isomorphic (no server-only or Prisma imports) so the admin form, the product
 * page and the server share one set of rules. The browser may use
 * resolveCustomisation to preview a price, but only the server's own result,
 * worked out from the product in the database, is ever charged.
 *
 * Options are identified by their name, which is unique within its list. If the
 * admin renames or removes an option, a cart line that used it no longer
 * resolves and the customer is asked to choose again.
 */

export const CUSTOMISATION_LIMITS = {
  colours: 20,
  items: 30,
  swapsPerItem: 10,
  extras: 20,
  optionName: 60,
  noteLabel: 60,
  note: 100,
  extraPrice: 100_000,
} as const;

/** Shown beside the options and matches the exchange policy. */
export const CUSTOMISED_EXCHANGE_NOTICE =
  "Customised items cannot be exchanged, unless we sent the wrong item or it does not match your choices.";

// Control characters (line breaks and tabs included) and invisible direction
// overrides, which could make a name read differently from what was typed.
// Unpaired surrogates are refused too: the database cannot store them.
const UNSAFE_TEXT =
  /[\u0000-\u001F\u007F-\u009F\u2028-\u202E\u2066-\u2069\uD800-\uDFFF]/u;

// Characters nobody can see (zero-width spaces, direction marks, tags). Dropped,
// so text that looks the same is the same. The joiners U+200C and U+200D stay
// inside words because Urdu and some emoji need them.
const INVISIBLE_TEXT =
  /[\u061C\u200B\u200E\u200F\u2060-\u2064\uFEFF\u{E0000}-\u{E007F}]|^[\s\u200C\u200D]+|[\s\u200C\u200D]+$/gu;

const singleLine = (value: string) =>
  value
    .normalize("NFC")
    .replace(INVISIBLE_TEXT, "")
    .replace(/[ \u00A0]+/g, " ")
    .trim();

const optionName = z
  .string()
  .max(CUSTOMISATION_LIMITS.optionName * 2)
  .transform(singleLine)
  .pipe(
    z
      .string()
      .min(1, "Enter a name.")
      .max(
        CUSTOMISATION_LIMITS.optionName,
        `Use at most ${CUSTOMISATION_LIMITS.optionName} characters for each name.`,
      )
      .refine((value) => !UNSAFE_TEXT.test(value), "Use plain text only."),
  );

const sameName = (value: string) => value.toLocaleLowerCase("en");

function findRepeat(names: string[]): number {
  const seen = new Set<string>();
  return names.findIndex((name) => {
    const key = sameName(name);
    if (seen.has(key)) return true;
    seen.add(key);
    return false;
  });
}

// ---------------------------------------------------------------------------
// Setup saved on the product
// ---------------------------------------------------------------------------

export const customisationSetupSchema = z.object({
  colours: z
    .array(optionName)
    .max(
      CUSTOMISATION_LIMITS.colours,
      `Add at most ${CUSTOMISATION_LIMITS.colours} colours.`,
    )
    .refine(
      (names) => findRepeat(names) === -1,
      "Two colours have the same name.",
    ),
  items: z
    .array(
      z
        .object({
          name: optionName,
          removable: z.boolean(),
          swaps: z
            .array(optionName)
            .max(
              CUSTOMISATION_LIMITS.swapsPerItem,
              `Add at most ${CUSTOMISATION_LIMITS.swapsPerItem} swaps for each item.`,
            )
            .refine(
              (names) => findRepeat(names) === -1,
              "Two swaps have the same name.",
            ),
        })
        .superRefine((item, context) => {
          if (!item.removable && item.swaps.length === 0) {
            context.addIssue({
              code: "custom",
              path: ["swaps"],
              message: "Tick “Can be removed” or add at least one swap.",
            });
          }
          if (
            item.swaps.some((swap) => sameName(swap) === sameName(item.name))
          ) {
            context.addIssue({
              code: "custom",
              path: ["swaps"],
              message: "A swap cannot have the same name as the item.",
            });
          }
        }),
    )
    .max(
      CUSTOMISATION_LIMITS.items,
      `Add at most ${CUSTOMISATION_LIMITS.items} items.`,
    )
    .superRefine((items, context) => {
      const repeat = findRepeat(items.map((item) => item.name));
      if (repeat !== -1) {
        context.addIssue({
          code: "custom",
          path: [repeat, "name"],
          message: "Two items have the same name.",
        });
      }
    }),
  extras: z
    .array(
      z.object({
        name: optionName,
        price: z.coerce
          .number({ message: "Enter a price, or 0 if it is free." })
          .int("Price must be a whole number of rupees.")
          .min(0, "Price cannot be negative.")
          .max(CUSTOMISATION_LIMITS.extraPrice, "Price looks too large."),
      }),
    )
    .max(
      CUSTOMISATION_LIMITS.extras,
      `Add at most ${CUSTOMISATION_LIMITS.extras} extras.`,
    )
    .superRefine((extras, context) => {
      const repeat = findRepeat(extras.map((extra) => extra.name));
      if (repeat !== -1) {
        context.addIssue({
          code: "custom",
          path: [repeat, "name"],
          message: "Two extras have the same name.",
        });
      }
    }),
  /** Empty means the customer is not offered a note. */
  noteLabel: z
    .string()
    .max(CUSTOMISATION_LIMITS.noteLabel * 2)
    .transform(singleLine)
    .pipe(
      z
        .string()
        .max(
          CUSTOMISATION_LIMITS.noteLabel,
          `Use at most ${CUSTOMISATION_LIMITS.noteLabel} characters for the note label.`,
        )
        .refine((value) => !UNSAFE_TEXT.test(value), "Use plain text only."),
    ),
});

export type CustomisationSetup = z.output<typeof customisationSetupSchema>;

export function emptyCustomisationSetup(): CustomisationSetup {
  return { colours: [], items: [], extras: [], noteLabel: "" };
}

export function hasCustomisationOptions(setup: CustomisationSetup): boolean {
  return (
    setup.colours.length > 0 ||
    setup.items.length > 0 ||
    setup.extras.length > 0 ||
    setup.noteLabel !== ""
  );
}

/** The saved setup for the admin form, whether or not customising is on. */
export function readCustomisationSetup(value: unknown): CustomisationSetup {
  const parsed = customisationSetupSchema.safeParse(value);
  return parsed.success ? parsed.data : emptyCustomisationSetup();
}

/** What a shopper may choose, or null when the product cannot be customised. */
export function activeCustomisation(product: {
  customisable?: boolean;
  customisation?: unknown;
}): CustomisationSetup | null {
  if (!product.customisable) return null;
  const setup = readCustomisationSetup(product.customisation);
  return hasCustomisationOptions(setup) ? setup : null;
}

// ---------------------------------------------------------------------------
// Choices sent by the customer: names only, never prices
// ---------------------------------------------------------------------------

export const customisationChoicesSchema = z
  .object({
    colour: optionName.nullable(),
    items: z
      .array(
        z
          .object({
            name: optionName,
            /** The replacement, or null when the item is left out. */
            swap: optionName.nullable(),
          })
          .strict(),
      )
      .max(CUSTOMISATION_LIMITS.items),
    extras: z.array(optionName).max(CUSTOMISATION_LIMITS.extras),
    note: z
      .string()
      .max(CUSTOMISATION_LIMITS.note * 2)
      .transform(singleLine)
      .pipe(
        z
          .string()
          .max(
            CUSTOMISATION_LIMITS.note,
            `Keep the note to ${CUSTOMISATION_LIMITS.note} characters.`,
          )
          .refine(
            (value) => !UNSAFE_TEXT.test(value),
            "Use plain text on one line in the note.",
          ),
      ),
  })
  .strict();

export type CustomisationChoices = z.output<typeof customisationChoicesSchema>;

export function emptyCustomisationChoices(): CustomisationChoices {
  return { colour: null, items: [], extras: [], note: "" };
}

export function hasCustomisationChoices(
  choices: CustomisationChoices,
): boolean {
  return (
    choices.colour !== null ||
    choices.items.length > 0 ||
    choices.extras.length > 0 ||
    choices.note.trim() !== ""
  );
}

// ---------------------------------------------------------------------------
// The checked result, copied onto the order
// ---------------------------------------------------------------------------

const wholeRupees = z.number().int().min(0);

export const customisationSummarySchema = z.object({
  basePrice: wholeRupees,
  colour: z.string().nullable(),
  items: z.array(z.object({ name: z.string(), swap: z.string().nullable() })),
  extras: z.array(z.object({ name: z.string(), price: wholeRupees })),
  note: z.object({ label: z.string(), text: z.string() }).nullable(),
});

export type CustomisationSummary = z.output<typeof customisationSummarySchema>;

export type ResolvedCustomisation = {
  /** The variant price plus every chosen extra, in whole rupees. */
  unitPrice: number;
  /** The choices in the product's own order. */
  choices: CustomisationChoices;
  summary: CustomisationSummary;
};

/**
 * Checks choices against the product's current setup and prices them. Returns
 * null when anything chosen is not offered, or is chosen twice.
 */
export function resolveCustomisation(
  setup: CustomisationSetup | null,
  choices: CustomisationChoices,
  basePrice: number,
): ResolvedCustomisation | null {
  if (!setup) return null;
  if (choices.colour !== null && !setup.colours.includes(choices.colour)) {
    return null;
  }

  const items = setup.items.flatMap((item) => {
    const choice = choices.items.find(({ name }) => name === item.name);
    if (!choice) return [];
    const offered =
      choice.swap === null ? item.removable : item.swaps.includes(choice.swap);
    return offered ? [{ name: item.name, swap: choice.swap }] : [];
  });
  const extras = setup.extras.filter(({ name }) =>
    choices.extras.includes(name),
  );
  // A shorter list means something was unknown, not offered or repeated.
  if (
    items.length !== choices.items.length ||
    extras.length !== choices.extras.length ||
    (choices.note !== "" && setup.noteLabel === "")
  ) {
    return null;
  }

  return {
    unitPrice: extras.reduce((sum, extra) => sum + extra.price, basePrice),
    choices: {
      colour: choices.colour,
      items,
      extras: extras.map(({ name }) => name),
      note: choices.note,
    },
    summary: {
      basePrice,
      colour: choices.colour,
      items,
      extras: extras.map(({ name, price }) => ({ name, price })),
      note: choices.note
        ? { label: setup.noteLabel, text: choices.note }
        : null,
    },
  };
}

/** The copy saved on an order line. Null for standard items and older orders. */
export function readCustomisationSummary(
  value: unknown,
): CustomisationSummary | null {
  const parsed = customisationSummarySchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Stored cart choices, or null when they cannot be read. */
export function readCustomisationChoices(
  value: unknown,
): CustomisationChoices | null {
  const parsed = customisationChoicesSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

// ---------------------------------------------------------------------------
// Display
// ---------------------------------------------------------------------------

export type CustomisationLine = { label: string; value: string };

const itemLine = (item: { name: string; swap: string | null }) =>
  item.swap === null
    ? { label: "Leave out", value: item.name }
    : { label: "Swap", value: `${item.swap} instead of ${item.name}` };

/** One line per choice, for pages, emails and the WhatsApp cart message. */
export function customisationLines(
  summary: CustomisationSummary | null,
): CustomisationLine[] {
  if (!summary) return [];
  return [
    ...(summary.colour ? [{ label: "Colour", value: summary.colour }] : []),
    ...summary.items.map(itemLine),
    ...summary.extras.map(({ name, price }) => ({
      label: "Extra",
      value: `${name} (${price > 0 ? `+${formatPrice(price)}` : "free"})`,
    })),
    ...(summary.note
      ? [{ label: summary.note.label, value: summary.note.text }]
      : []),
  ];
}

/**
 * The lines for the Track order page, which opens without a login: it says that
 * a personal note was added but never shows its words.
 */
export function publicCustomisationLines(
  summary: CustomisationSummary | null,
): CustomisationLine[] {
  if (!summary) return [];
  return [
    ...customisationLines({ ...summary, note: null }),
    ...(summary.note ? [{ label: "Personal note", value: "Added" }] : []),
  ];
}

/** Lines for a cart choice that is no longer offered, so it has no prices. */
export function unpricedChoiceLines(
  choices: CustomisationChoices | null,
): CustomisationLine[] {
  if (!choices) return [];
  return [
    ...(choices.colour ? [{ label: "Colour", value: choices.colour }] : []),
    ...choices.items.map(itemLine),
    ...choices.extras.map((name) => ({ label: "Extra", value: name })),
    ...(choices.note ? [{ label: "Note", value: choices.note }] : []),
  ];
}
