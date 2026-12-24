import { z } from "zod";
import { CUSTOM_REQUEST_WHATSAPP_PHOTO_NOTE } from "@/lib/custom-request-images";
import type { CustomRequestIdea } from "@/lib/custom-request-schema";
import { formatPrice } from "@/lib/format";

/**
 * What a custom request says, and how it reads. The summary on the form, the
 * WhatsApp message, the owner email and the admin page all use the same lines.
 */

const itemInsideSchema = z.object({
  name: z.string(),
  quantity: z.number().int().positive(),
});

export type ItemInside = z.output<typeof itemInsideSchema>;

/** Items saved on a request. Empty for older requests. */
export function readItemsInside(value: unknown): ItemInside[] {
  const parsed = z.array(itemInsideSchema).safeParse(value);
  return parsed.success ? parsed.data : [];
}

export type CustomRequestDetails = {
  /** Null on requests sent before the form asked for it. */
  productType: string | null;
  /** The shop product the idea starts from. Null means from scratch. */
  baseProductTitle: string | null;
  theme: string | null;
  itemIdea: string;
  colours: string[];
  /** Free text from older requests. */
  coloursSize: string | null;
  size: string | null;
  itemsInside: ItemInside[];
  personalisation: string | null;
  ageRange: string | null;
  quantity: number;
  neededBy: Date | null;
  budget: number | null;
  notes: string | null;
  giftWrap: boolean;
  giftNote: string | null;
};

export const customRequestDetailSelect = {
  productType: true,
  baseProductTitle: true,
  theme: true,
  itemIdea: true,
  colours: true,
  coloursSize: true,
  size: true,
  itemsInside: true,
  personalisation: true,
  ageRange: true,
  quantity: true,
  neededBy: true,
  budget: true,
  notes: true,
  giftWrap: true,
  giftNote: true,
} as const;

export function toCustomRequestDetails(
  data: CustomRequestIdea,
  baseProductTitle: string | null,
): CustomRequestDetails {
  return {
    productType: data.productType,
    baseProductTitle,
    theme: data.theme || null,
    itemIdea: data.itemIdea,
    colours: [
      ...new Set([
        ...data.colours,
        ...(data.otherColours ? [data.otherColours] : []),
      ]),
    ],
    coloursSize: null,
    size: data.size || null,
    itemsInside: data.itemsInside,
    personalisation: data.personalisation || null,
    ageRange: data.ageRange || null,
    quantity: data.quantity,
    neededBy: data.neededBy ? new Date(`${data.neededBy}T00:00:00Z`) : null,
    budget: data.budget,
    notes: data.notes || null,
    giftWrap: data.giftWrap,
    giftNote: data.giftNote || null,
  };
}

// neededBy is a calendar date stored at midnight UTC.
const neededByFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** A null value means the customer left it out. */
export type CustomRequestLine = { label: string; value: string | null };

/** Every detail except gift wrapping, which each place shows in its own way. */
export function customRequestLines(
  details: Omit<CustomRequestDetails, "giftWrap" | "giftNote">,
): CustomRequestLine[] {
  // Requests from the older form never had these questions.
  const isOlder = details.productType === null;
  const lines: CustomRequestLine[] = [
    ...(isOlder
      ? []
      : [
          { label: "Product type", value: details.productType },
          {
            label: "Starting from",
            value: details.baseProductTitle ?? "From scratch",
          },
          { label: "Theme or occasion", value: details.theme },
        ]),
    { label: "Idea", value: details.itemIdea },
    ...(details.coloursSize || isOlder
      ? [{ label: "Colours / size", value: details.coloursSize }]
      : []),
    ...(isOlder
      ? []
      : [
          { label: "Colours", value: details.colours.join(", ") || null },
          { label: "Size", value: details.size },
          {
            label: "Items inside",
            value:
              details.itemsInside
                .map(({ name, quantity }) => `${quantity} × ${name}`)
                .join("\n") || null,
          },
          { label: "Name or message", value: details.personalisation },
          { label: "Child’s age range", value: details.ageRange },
        ]),
    { label: "Quantity", value: String(details.quantity) },
    {
      label: "Budget",
      value: details.budget === null ? null : formatPrice(details.budget),
    },
    {
      label: "Needed by",
      value: details.neededBy
        ? neededByFormatter.format(details.neededBy)
        : null,
    },
    { label: "Notes", value: details.notes },
  ];
  return lines;
}

/** The customer's gift choice for the form's summary and WhatsApp. */
export function customRequestGiftLines(
  { giftWrap, giftNote }: Pick<CustomRequestDetails, "giftWrap" | "giftNote">,
  giftWrapFee: number,
): CustomRequestLine[] {
  return [
    {
      label: "Gift wrapping",
      value: giftWrap ? `Yes, please (${formatPrice(giftWrapFee)})` : null,
    },
    { label: "Gift message", value: giftNote },
  ];
}

/**
 * The message for "Send on WhatsApp". It leaves out the phone number and
 * email: WhatsApp already shows the sender's number to the shop, and an email
 * address does not need to travel through a link.
 */
export function buildCustomRequestWhatsAppMessage(
  customerName: string,
  details: CustomRequestDetails,
  giftWrapFee: number,
): string {
  const lines = [
    ...customRequestLines(details),
    ...customRequestGiftLines(details, giftWrapFee),
  ].flatMap(({ label, value }) =>
    value === null
      ? []
      : [`${label}: ${value.includes("\n") ? `\n${value}` : value}`],
  );
  return [
    "Hello Art Passion! I would like to ask about a custom order.",
    `Name: ${customerName}`,
    ...lines,
    // The message is text only: photos are attached in WhatsApp itself.
    "",
    CUSTOM_REQUEST_WHATSAPP_PHOTO_NOTE,
  ].join("\n");
}
