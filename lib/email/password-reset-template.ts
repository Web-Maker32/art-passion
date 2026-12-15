import { escapeHtml, type OwnerEmailMessage } from "@/lib/email/template";

/**
 * Password reset email. The link carries the raw token; it is the only place
 * that token ever exists. Plain, light HTML that reads well in any client.
 */
export function buildPasswordResetEmail(input: {
  name: string;
  resetUrl: string;
  storeName: string;
}): OwnerEmailMessage {
  const subject = `Reset your ${input.storeName} password`;
  const name = escapeHtml(input.name);
  const url = escapeHtml(input.resetUrl);
  const store = escapeHtml(input.storeName);

  const html = `<!doctype html>
<html>
  <body style="margin: 0; padding: 24px; background: #f7f4ec; font-family: Arial, Helvetica, sans-serif; color: #111827;">
    <div style="max-width: 520px; margin: 0 auto; background: #ffffff; border: 1px solid #e5dcc3; border-radius: 12px; padding: 28px;">
      <p style="margin: 0 0 4px; color: #8a6d1d; font-size: 13px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase;">${store}</p>
      <h1 style="margin: 0 0 16px; font-size: 22px; color: #0a3533;">Reset your password</h1>
      <p style="margin: 0 0 12px; font-size: 15px; line-height: 1.6;">Hello ${name},</p>
      <p style="margin: 0 0 20px; font-size: 15px; line-height: 1.6;">We received a request to reset the password for your ${store} account. Choose a new password with the button below. The link works for 1 hour and can be used once.</p>
      <p style="margin: 0 0 24px;">
        <a href="${url}" style="display: inline-block; background: #0f4c4a; color: #fbf8f1; text-decoration: none; font-weight: 700; font-size: 15px; padding: 12px 22px; border-radius: 8px;">Choose a new password</a>
      </p>
      <p style="margin: 0 0 8px; font-size: 13px; line-height: 1.6; color: #4b5563;">If the button does not work, copy this link into your browser:</p>
      <p style="margin: 0 0 20px; font-size: 13px; line-height: 1.6; word-break: break-all;"><a href="${url}" style="color: #0f4c4a;">${url}</a></p>
      <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #4b5563;">If you did not ask for this, you can ignore this email. Your password stays the same.</p>
    </div>
  </body>
</html>`;

  const text = [
    `Hello ${input.name},`,
    "",
    `We received a request to reset the password for your ${input.storeName} account.`,
    "Choose a new password here (the link works for 1 hour and can be used once):",
    input.resetUrl,
    "",
    "If you did not ask for this, you can ignore this email. Your password stays the same.",
  ].join("\n");

  return { subject, html, text };
}
