import type { CustomRequestStatus } from "@/generated/prisma/client";
import type { ChipTone } from "@/components/admin/chip";

/** Admin labels and chip tones for custom request statuses, in workflow order. */
export const customRequestStatusLabels: Record<CustomRequestStatus, string> = {
  NEW: "New",
  CONTACTED: "Contacted",
  ACCEPTED: "Accepted",
  DECLINED: "Declined",
  COMPLETED: "Completed",
};

export const customRequestStatusTones: Record<CustomRequestStatus, ChipTone> = {
  NEW: "gold",
  CONTACTED: "teal",
  ACCEPTED: "success",
  DECLINED: "neutral",
  COMPLETED: "outline",
};

const neededByFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** neededBy is a calendar date stored at midnight UTC. */
export function formatNeededBy(date: Date | null): string {
  return date ? neededByFormatter.format(date) : "—";
}

/** The opening WhatsApp message for replying to a custom request. */
export function customRequestReplyMessage(
  customerName: string,
  reference: string,
): string {
  return `Hello ${customerName}, this is Art Passion about your custom order request ${reference}.`;
}
