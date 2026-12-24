import { z } from "zod";
import { normalizePakistaniPhone } from "@/lib/phone";
import {
  cleanLine,
  cleanParagraphs,
  isPlainLine,
  isPlainText,
} from "@/lib/plain-text";

/**
 * Isomorphic validation for the /custom-order form. The client uses it for
 * instant feedback; the server action validates again with the same schema.
 */

export const CUSTOM_REQUEST_MAX_QUANTITY = 500;
export const CUSTOM_REQUEST_MAX_BUDGET = 10_000_000;

/** Shown to the customer and saved as these words. No date of birth is asked. */
export const CHILD_AGE_RANGES = [
  "Under 3 years",
  "3 to 5 years",
  "6 to 8 years",
  "9 to 12 years",
  "13 years or older",
] as const;

export const CUSTOM_REQUEST_LIMITS = {
  choice: 60,
  colours: 10,
  otherColours: 100,
  items: 15,
  personalisation: 200,
  itemIdea: 1000,
  notes: 1000,
  giftNote: 200,
} as const;

const line = (max: number, label: string) =>
  z
    .string()
    // Refuses very long text before any work is done on it.
    .max(max * 2, `${label} must be at most ${max} characters.`)
    .transform(cleanLine)
    .pipe(
      z
        .string()
        .max(max, `${label} must be at most ${max} characters.`)
        .refine(isPlainLine, "Use plain text on one line."),
    );

const paragraphs = (max: number, label: string, min = 0, minMessage = "") =>
  z
    .string()
    // Refuses very long text before any work is done on it.
    .max(max * 2, `${label} must be at most ${max} characters.`)
    .transform(cleanParagraphs)
    .pipe(
      z
        .string()
        .min(min, minMessage)
        .max(max, `${label} must be at most ${max} characters.`)
        .refine(isPlainText, "Use plain text only."),
    );

const optionalLine = (max: number, label: string) =>
  line(max, label).optional().default("");

const optionalParagraphs = (max: number, label: string) =>
  paragraphs(max, label).optional().default("");

const quantity = z.coerce
  .number({ error: "Enter a quantity from 1 to 500." })
  .int("Enter a whole number.")
  .min(1, "Enter a quantity from 1 to 500.")
  .max(CUSTOM_REQUEST_MAX_QUANTITY, "Enter a quantity from 1 to 500.");

/** Today's date in Pakistan as YYYY-MM-DD, the format of <input type="date">. */
export function todayInPakistan(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function isRealDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

export const customRequestFieldsSchema = z.object({
  customerName: line(100, "Name").refine(
    (value) => value.length >= 2,
    "Enter your name.",
  ),
  customerPhone: z
    .string()
    .trim()
    .min(1, "Enter your mobile number.")
    .max(40, "Enter a valid Pakistani mobile number.")
    .transform((value, context) => {
      const normalized = normalizePakistaniPhone(value);
      if (!normalized) {
        context.addIssue({
          code: "custom",
          message: "Enter a valid Pakistani mobile number, like 0300 1234567.",
        });
        return z.NEVER;
      }
      return normalized;
    }),
  customerEmail: z
    .string()
    .trim()
    .max(254, "Enter a valid email address.")
    .refine(
      (value) => value === "" || z.email().safeParse(value).success,
      "Enter a valid email address.",
    )
    .optional()
    .default(""),
  // A name from the admin's list or the customer's own words. Both are only
  // text for the owner to read, so any plain text is accepted.
  productType: line(CUSTOM_REQUEST_LIMITS.choice, "Product type").refine(
    (value) => value !== "",
    "Choose what you would like made.",
  ),
  /** A published product to start from. Empty means from scratch. */
  baseProductSlug: optionalLine(200, "Product"),
  theme: optionalLine(CUSTOM_REQUEST_LIMITS.choice, "Theme"),
  itemIdea: paragraphs(
    CUSTOM_REQUEST_LIMITS.itemIdea,
    "Your idea",
    3,
    "Tell us what you would like made.",
  ),
  colours: z
    .array(line(CUSTOM_REQUEST_LIMITS.choice, "Colour"))
    .max(
      CUSTOM_REQUEST_LIMITS.colours,
      `Choose at most ${CUSTOM_REQUEST_LIMITS.colours} colours.`,
    )
    .transform((names) => names.filter(Boolean))
    .optional()
    .default([]),
  otherColours: optionalLine(
    CUSTOM_REQUEST_LIMITS.otherColours,
    "Other colours",
  ),
  size: optionalLine(CUSTOM_REQUEST_LIMITS.choice, "Size"),
  itemsInside: z
    .array(
      z
        .object({
          name: line(CUSTOM_REQUEST_LIMITS.choice, "Item"),
          quantity,
        })
        .strict()
        .refine((item) => item.name !== "" || item.quantity === 1, {
          path: ["name"],
          message: "Enter the item name.",
        }),
    )
    .max(
      CUSTOM_REQUEST_LIMITS.items,
      `Add at most ${CUSTOM_REQUEST_LIMITS.items} items.`,
    )
    // An untouched row is not an item.
    .transform((items) => items.filter(({ name }) => name !== ""))
    .optional()
    .default([]),
  personalisation: optionalParagraphs(
    CUSTOM_REQUEST_LIMITS.personalisation,
    "Name or message",
  ),
  ageRange: z
    .enum(["", ...CHILD_AGE_RANGES], { error: "Choose an age range." })
    .optional()
    .default(""),
  quantity,
  neededBy: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine(
      (value) => value === "" || /^\d{4}-\d{2}-\d{2}$/.test(value),
      "Choose a valid date.",
    )
    .refine((value) => value === "" || isRealDate(value), "Choose a valid date.")
    .refine(
      (value) => value === "" || value >= todayInPakistan(),
      "Choose today or a later date.",
    ),
  budget: z
    .string()
    .trim()
    .optional()
    .default("")
    .transform((value, context) => {
      // Accepts "2500", "2,500" or "Rs 2,500"; stores whole rupees.
      const cleaned = value.replace(/^rs\.?\s*/i, "").replace(/,/g, "");
      if (cleaned === "") return null;
      if (!/^\d+$/.test(cleaned)) {
        context.addIssue({
          code: "custom",
          message: "Enter the budget in whole rupees, like 2500.",
        });
        return z.NEVER;
      }
      const rupees = Number(cleaned);
      if (rupees < 1 || rupees > CUSTOM_REQUEST_MAX_BUDGET) {
        context.addIssue({
          code: "custom",
          message: "Enter a budget from Rs 1 to Rs 10,000,000.",
        });
        return z.NEVER;
      }
      return rupees;
    }),
  notes: optionalParagraphs(CUSTOM_REQUEST_LIMITS.notes, "Notes"),
  // Gift wrapping: a yes/no and an optional message for the card. The fee
  // is added to the quote, so nothing here is a price.
  giftWrap: z.boolean().optional().default(false),
  giftNote: optionalParagraphs(CUSTOM_REQUEST_LIMITS.giftNote, "Gift message"),
});

/** Everything except who is asking: steps 1 to 3 of the form. */
export const customRequestIdeaSchema = customRequestFieldsSchema.omit({
  customerName: true,
  customerPhone: true,
  customerEmail: true,
});

export type CustomRequestIdea = z.output<typeof customRequestIdeaSchema>;

/** What the server action accepts: the fields plus anti-spam inputs. */
export const customRequestSchema = customRequestFieldsSchema
  .extend({
    idempotencyKey: z.string().uuid("Refresh the page and try again."),
    honeypot: z.string().max(0, "Invalid submission."),
  })
  .strict();

export type CustomRequestFormInput = z.input<typeof customRequestSchema>;
export type CustomRequestFormOutput = z.output<typeof customRequestSchema>;
export type CustomRequestData = z.output<typeof customRequestFieldsSchema>;
