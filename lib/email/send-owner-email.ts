import "server-only";

import { createResendClient } from "@/lib/email/client";
import type { OwnerEmailConfig } from "@/lib/email/config";
import type { OwnerEmailMessage } from "@/lib/email/template";

/** One retry after the first attempt. */
export const OWNER_EMAIL_ATTEMPTS = 2;

/**
 * Sends one owner notification, retrying once. Both attempts carry the same
 * Resend idempotency key, so if the first attempt did reach Resend but its
 * reply was lost, the retry cannot send a second copy.
 *
 * Never throws; returns whether Resend accepted the email.
 */
export async function sendOwnerEmail(
  config: OwnerEmailConfig,
  message: OwnerEmailMessage,
  idempotencyKey: string,
): Promise<boolean> {
  const client = createResendClient(config.apiKey);
  for (let attempt = 1; attempt <= OWNER_EMAIL_ATTEMPTS; attempt += 1) {
    try {
      const { error } = await client.emails.send(
        {
          from: config.from,
          to: config.to,
          subject: message.subject,
          html: message.html,
          text: message.text,
        },
        { idempotencyKey },
      );
      if (!error) return true;
    } catch {
      // Network failure: fall through to the retry.
    }
  }
  return false;
}
