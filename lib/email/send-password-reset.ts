import "server-only";

import { createResendClient } from "@/lib/email/client";
import { buildPasswordResetEmail } from "@/lib/email/password-reset-template";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";
import { siteConfig } from "@/lib/site-config";

/**
 * Sends the reset link to the customer. Needs RESEND_API_KEY and EMAIL_FROM.
 * Note: with the Resend test sender (onboarding@resend.dev) Resend only
 * delivers to the Resend account owner, so real customers need a verified
 * domain in EMAIL_FROM.
 *
 * Never throws and never logs the address or the link.
 */
export async function sendPasswordResetEmail(input: {
  to: string;
  name: string;
  token: string;
  idempotencyKey: string;
}): Promise<boolean> {
  const apiKey = env.RESEND_API_KEY?.trim();
  const from = env.EMAIL_FROM?.trim();
  if (!apiKey || !from) {
    logger.warn("password_reset_email_disabled");
    return false;
  }

  const siteUrl = env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "");
  const message = buildPasswordResetEmail({
    name: input.name,
    resetUrl: `${siteUrl}/reset-password?token=${input.token}`,
    storeName: siteConfig.storeName,
  });

  try {
    const { error } = await createResendClient(apiKey).emails.send(
      {
        from,
        to: input.to,
        subject: message.subject,
        html: message.html,
        text: message.text,
      },
      { idempotencyKey: input.idempotencyKey },
    );
    if (!error) return true;
  } catch {
    // Network failure: reported below.
  }
  logger.warn("password_reset_email_failed");
  return false;
}
