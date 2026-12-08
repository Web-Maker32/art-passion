import { z } from "zod";
import { CUSTOM_REQUEST_WHATSAPP_PHOTO_NOTE } from "@/lib/custom-request-images";
import { formatPrice } from "@/lib/format";
import { normalizePakistaniPhone } from "@/lib/phone";

/**
 * Isomorphic validation for the /custom-order form. The client uses it for
 * instant feedback; the server action validates again with the same schema.
 */

export const CUSTOM_REQUEST_MAX_QUANTITY = 500;
export const CUSTOM_REQUEST_MAX_BUDGET = 10_000_000;

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be at most ${max} characters.`)
    .optional()
    .default("");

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
  customerName: z
    .string()
    .trim()
    .min(2, "Enter your name.")
    .max(100, "Name must be at most 100 characters."),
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
  itemIdea: z
    .string()
    .trim()
    .min(3, "Tell us what you would like made.")
    .max(1000, "Item idea must be at most 1000 characters."),
  quantity: z.coerce
    .number({ error: "Enter a quantity from 1 to 500." })
    .int("Enter a whole number.")
    .min(1, "Enter a quantity from 1 to 500.")
    .max(CUSTOM_REQUEST_MAX_QUANTITY, "Enter a quantity from 1 to 500."),
  coloursSize: optionalText(200, "Colours and size"),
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
  notes: optionalText(1000, "Notes"),
  // Gift wrapping: a yes/no and an optional message for the card. The fee
  // is added to the quote, so nothing here is a price.
  giftWrap: z.boolean().optional().default(false),
  giftNote: optionalText(200, "Gift message"),
});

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

/**
 * The WhatsApp message for "Send on WhatsApp". It leaves out the phone number
 * and email: WhatsApp already shows the sender's number to the shop, and an
 * email address does not need to travel through a link.
 */
export function buildCustomRequestWhatsAppMessage(
  data: Pick<
    CustomRequestData,
    | "customerName"
    | "itemIdea"
    | "quantity"
    | "coloursSize"
    | "neededBy"
    | "budget"
    | "notes"
    | "giftWrap"
    | "giftNote"
  >,
  options: { giftWrapFee?: number } = {},
): string {
  const lines = [
    "Hello Art Passion! I would like to ask about a custom order.",
    `Name: ${data.customerName}`,
    `Item idea: ${data.itemIdea}`,
    `Quantity: ${data.quantity}`,
  ];
  if (data.coloursSize) lines.push(`Colours / size: ${data.coloursSize}`);
  if (data.neededBy) lines.push(`Needed by: ${data.neededBy}`);
  if (data.budget !== null) lines.push(`Budget: ${formatPrice(data.budget)}`);
  if (data.notes) lines.push(`Notes: ${data.notes}`);
  if (data.giftWrap) {
    lines.push(
      options.giftWrapFee
        ? `Gift wrapping: Yes, please (${formatPrice(options.giftWrapFee)})`
        : "Gift wrapping: Yes, please",
    );
  }
  if (data.giftNote) lines.push(`Gift message: ${data.giftNote}`);
  // The message is text only: photos are attached in WhatsApp itself.
  lines.push("", CUSTOM_REQUEST_WHATSAPP_PHOTO_NOTE);
  return lines.join("\n");
}
