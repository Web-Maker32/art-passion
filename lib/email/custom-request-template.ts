import {
  customRequestLines,
  type CustomRequestDetails,
} from "@/lib/custom-request-details";
import { formatPakistaniMobile } from "@/lib/phone";
import { escapeHtml, type OwnerEmailMessage } from "@/lib/email/template";

export type OwnerEmailCustomRequest = CustomRequestDetails & {
  reference: string;
  createdAt: Date;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
};

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Karachi",
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function buildOwnerCustomRequestEmail(
  request: OwnerEmailCustomRequest,
  options: { adminRequestUrl: string; photosChosen?: number },
): OwnerEmailMessage {
  const subject = `New custom request ${request.reference}`;
  const details: Array<[string, string]> = [
    ["Name", request.customerName],
    ["Phone", formatPakistaniMobile(request.customerPhone)],
    ["Email", request.customerEmail || "Not provided"],
    ...customRequestLines(request).map(({ label, value }): [string, string] => [
      label,
      // Prices use a plain space, like the order email.
      value?.replaceAll("\u00A0", " ") ?? "Not given",
    ]),
    ["Gift wrapping", request.giftWrap ? "Yes, add it to the quote" : "No"],
    ["Gift message", request.giftNote || "None"],
    // A number only: the photos themselves never travel in an email.
    ["Photos chosen", String(options.photosChosen ?? 0)],
  ];
  const received = dateFormatter.format(request.createdAt);
  const reminder =
    "This is a request, not an order. No price has been agreed. Contact the customer to discuss it.";

  const rows = details
    .map(
      ([label, value]) => `
          <tr>
            <td style="padding: 4px 16px 4px 0; color: #4b5563; font-size: 14px; vertical-align: top;">${escapeHtml(label)}</td>
            <td style="padding: 4px 0; color: #111827; font-size: 14px; font-weight: 600; white-space: pre-line;">${escapeHtml(value)}</td>
          </tr>`,
    )
    .join("");

  const html = `<!doctype html>
<html lang="en">
  <body style="margin: 0; padding: 24px; background-color: #f4f1ea; font-family: Helvetica, Arial, sans-serif;">
    <div style="max-width: 600px; margin: 0 auto; padding: 24px; background-color: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px;">
      <p style="margin: 0 0 4px; color: #6b7280; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase;">Art Passion</p>
      <h1 style="margin: 0; color: #0a3533; font-size: 22px;">New custom request ${escapeHtml(request.reference)}</h1>
      <p style="margin: 4px 0 0; color: #4b5563; font-size: 14px;">Received ${escapeHtml(received)}</p>
      <table role="presentation" style="width: 100%; margin-top: 16px; border-collapse: collapse;">
        <tbody>${rows}
        </tbody>
      </table>
      <p style="margin: 24px 0 0; padding: 12px 16px; background-color: #f9f7f2; border-left: 3px solid #e6c875; color: #0a3533; font-size: 14px;">${escapeHtml(reminder)}</p>
      <p style="margin: 20px 0 0;">
        <a href="${escapeHtml(options.adminRequestUrl)}" style="display: inline-block; padding: 12px 20px; background-color: #0a3533; color: #ffffff; font-size: 14px; font-weight: 600; text-decoration: none; border-radius: 6px;">Open the request in admin</a>
      </p>
      <p style="margin: 20px 0 0; color: #6b7280; font-size: 12px;">Automatic notification from the Art Passion shop. You are receiving this because someone sent a custom order request.</p>
    </div>
  </body>
</html>`;

  const text = [
    `New custom request ${request.reference}`,
    `Received: ${received}`,
    "",
    ...details.map(([label, value]) => `${label}: ${value}`),
    "",
    reminder,
    "",
    `Open the request in admin: ${options.adminRequestUrl}`,
  ].join("\n");

  return { subject, html, text };
}
