import { env } from "@/lib/env";
import { buildWhatsAppLink } from "@/lib/whatsapp";

/**
 * Shown instead of "Forgot password?" while the shop cannot email customers
 * (no verified email domain yet; see canEmailCustomers).
 */
export function PasswordHelp({
  guestHint = true,
}: {
  /** Leave out where the page already says guests can check out. */
  guestHint?: boolean;
}) {
  const whatsappHref = buildWhatsAppLink({
    number: env.WHATSAPP_NUMBER,
    message: "Hello Art Passion! I forgot the password for my account.",
  });

  return (
    <p className="text-muted-foreground text-sm">
      Forgot your password?{" "}
      {whatsappHref ? (
        <a
          className="text-brand dark:text-gold-light hover-fine:hover:underline focus-visible:outline-ring inline-flex min-h-11 items-center rounded-sm font-semibold underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
          href={whatsappHref}
          rel="noopener noreferrer"
          target="_blank"
        >
          Message us on WhatsApp
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      ) : (
        "Message us on WhatsApp"
      )}{" "}
      and we will help.{guestHint ? " You can also check out as a guest." : null}
    </p>
  );
}
