import { z } from "zod";
import { optionName } from "@/lib/customisation";

/**
 * The lists the admin edits for the custom order form: product types, themes,
 * colours and sizes. Isomorphic, so the admin page checks names with the same
 * rules as the server.
 */

export const CUSTOM_OPTION_KINDS = [
  "PRODUCT_TYPE",
  "THEME",
  "COLOUR",
  "SIZE",
] as const;

export type CustomOptionKind = (typeof CUSTOM_OPTION_KINDS)[number];

export const MAX_CUSTOM_OPTIONS_PER_KIND = 40;

export const customOptionKindText: Record<
  CustomOptionKind,
  { title: string; one: string; example: string }
> = {
  PRODUCT_TYPE: {
    title: "Product types",
    one: "product type",
    example: "e.g. Felt book",
  },
  THEME: {
    title: "Themes and occasions",
    one: "theme",
    example: "e.g. Birthday",
  },
  COLOUR: { title: "Colours", one: "colour", example: "e.g. Sky blue" },
  SIZE: { title: "Sizes", one: "size", example: "e.g. Small (up to 15 cm)" },
};

const id = z.string().min(1, "Unknown option.").max(128);

export const createCustomOptionSchema = z.object({
  kind: z.enum(CUSTOM_OPTION_KINDS),
  name: optionName,
});

export const renameCustomOptionSchema = z.object({ id, name: optionName });

export const hideCustomOptionSchema = z.object({ id, hidden: z.boolean() });

export const moveCustomOptionSchema = z.object({
  id,
  direction: z.enum(["up", "down"]),
});

export type AdminCustomOption = { id: string; name: string; hidden: boolean };

export type AdminCustomOptionLists = Record<
  CustomOptionKind,
  AdminCustomOption[]
>;

/** The names the custom order form offers. A list can be empty. */
export type CustomOrderOptions = {
  productTypes: string[];
  themes: string[];
  colours: string[];
  sizes: string[];
};
