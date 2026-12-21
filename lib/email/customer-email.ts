import { env } from "@/lib/env";

/**
 * The domain of an EMAIL_FROM value such as "Art Passion <hello@shop.pk>"
 * or "hello@shop.pk". Null when there is no usable address.
 */
export function emailFromDomain(from: string): string | null {
  const bracketed = from.match(/<([^>]+)>/);
  const address = (bracketed ? bracketed[1]! : from).trim();
  const at = address.lastIndexOf("@");
  if (at <= 0 || at === address.length - 1) return null;
  return address.slice(at + 1).toLowerCase();
}

/**
 * True only when the shop can email any customer: Resend is set up and
 * EMAIL_FROM uses the shop's own verified domain. Resend's shared test sender
 * (onboarding@resend.dev) only delivers to the Resend account owner, so with
 * it password reset is hidden and customers are pointed to WhatsApp instead.
 * Setting EMAIL_FROM to an address on a verified domain turns it back on.
 */
export function canEmailCustomers(): boolean {
  const apiKey = env.RESEND_API_KEY?.trim();
  const from = env.EMAIL_FROM?.trim();
  if (!apiKey || !from) return false;
  const domain = emailFromDomain(from);
  if (!domain) return false;
  return domain !== "resend.dev" && !domain.endsWith(".resend.dev");
}
