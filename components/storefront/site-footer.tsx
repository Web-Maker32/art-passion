import Link from "next/link";
import type { ReactNode } from "react";
import { Heart, Mail, MessageCircle, Truck, Wallet } from "lucide-react";
import { cn } from "cn";
import { Container } from "@/components/storefront/container";
import { Logo } from "@/components/logo";
import type { StoreCategory } from "@/lib/queries/categories";
import { deliveryInfoLine, isOwnerTodo, siteConfig } from "@/lib/site-config";
import { buildWhatsAppLink } from "@/lib/whatsapp";

const helpLinks = [
  { href: "/custom-order", label: "Request a custom order" },
  { href: "/track-order", label: "Track order" },
  { href: "/faq", label: "FAQ" },
  { href: "/shipping-and-returns", label: "Shipping and exchanges" },
  { href: "/payment-info", label: "Payment information" },
  { href: "/contact", label: "Contact" },
];

const companyLinks = [
  { href: "/about", label: "About us" },
  { href: "/privacy-policy", label: "Privacy policy" },
  { href: "/terms", label: "Terms" },
];

/** Longer link lists use two columns so the footer stays short on phones. */
const MAX_SINGLE_COLUMN_LINKS = 8;

const copyrightYear = new Date().getFullYear();

export function SiteFooter({ categories }: { categories: StoreCategory[] }) {
  const whatsapp = buildWhatsAppLink({
    number: siteConfig.whatsappNumber,
    message:
      "Hello Art Passion! I have a question about your handmade products.",
  });
  const shopLinks = [
    { href: "/products", label: "Shop all" },
    ...categories.map(({ name, slug }) => ({
      href: `/categories/${slug}`,
      label: name,
    })),
  ];
  const hasInstagram = !isOwnerTodo(siteConfig.instagramUrl);
  const hasFacebook = !isOwnerTodo(siteConfig.facebookUrl);
  const hasEmail = !isOwnerTodo(siteConfig.contactEmail);
  const hasCity = !isOwnerTodo(siteConfig.city);

  return (
    <footer className="border-brand-gold/40 bg-brand-deep text-brand-foreground relative z-30 mt-auto border-t pb-[88px]">
      <Container className="grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
        <div className="sm:col-span-2 lg:col-span-1">
          {/* Named by its visible text: the store name and tagline. */}
          <Link
            className="focus-visible:outline-gold-light inline-flex items-center gap-4 rounded-md p-2 focus-visible:outline-2 focus-visible:outline-offset-2"
            href="/"
          >
            <Logo alt="" priority={false} size={88} variant="gold" />
            <span>
              <span className="font-brand-display text-brand-gold block text-2xl leading-none font-semibold">
                {siteConfig.storeName}
              </span>{" "}
              <span className="text-brand-foreground/85 mt-1.5 block text-xs tracking-[0.08em]">
                {siteConfig.tagline}
              </span>
            </span>
          </Link>
          <p className="text-brand-foreground/80 mt-4 max-w-xs text-sm leading-relaxed">
            Thoughtful, handmade pieces and creative kits, packed by hand and
            sent from {siteConfig.country}.
          </p>
          {(whatsapp || hasEmail) && (
            <ul className="mt-5 space-y-1 text-sm">
              {whatsapp && (
                <li>
                  <a
                    className="text-brand-foreground/85 hover-fine:hover:text-brand-gold focus-visible:outline-gold-light duration-interaction inline-flex min-h-11 items-center gap-2.5 rounded-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                    href={whatsapp}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    <MessageCircle
                      aria-hidden="true"
                      className="text-brand-gold size-4"
                    />
                    WhatsApp us
                  </a>
                </li>
              )}
              {hasEmail && (
                <li>
                  <a
                    className="text-brand-foreground/85 hover-fine:hover:text-brand-gold focus-visible:outline-gold-light duration-interaction inline-flex min-h-11 items-center gap-2.5 rounded-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                    href={`mailto:${siteConfig.contactEmail}`}
                  >
                    <Mail
                      aria-hidden="true"
                      className="text-brand-gold size-4"
                    />
                    {siteConfig.contactEmail}
                  </a>
                </li>
              )}
            </ul>
          )}
          <SocialLinks hasFacebook={hasFacebook} hasInstagram={hasInstagram} />
        </div>
        <FooterLinkList heading="Shop" links={shopLinks} />
        <FooterLinkList heading="Help" links={helpLinks} />
        <FooterLinkList heading="Company" links={companyLinks} />
      </Container>

      <div className="border-brand-gold/30 border-t">
        <Container className="flex flex-col items-center justify-center gap-2 py-4 text-center text-sm font-medium sm:flex-row sm:gap-5">
          <span className="text-brand-gold inline-flex items-center gap-2">
            <Truck aria-hidden="true" className="size-4" />
            {deliveryInfoLine}
          </span>
          <span
            aria-hidden="true"
            className="text-brand-gold/40 hidden sm:inline"
          >
            •
          </span>
          <span className="text-brand-foreground/85 inline-flex items-center gap-2">
            <Wallet aria-hidden="true" className="text-brand-gold size-4" />
            Pay easily with Easypaisa
          </span>
        </Container>
      </div>

      <div className="border-brand-gold/30 border-t">
        <Container className="flex flex-col items-center justify-between gap-2 py-5 text-center text-sm sm:flex-row sm:text-left">
          <p className="text-brand-foreground/70">
            © {copyrightYear} {siteConfig.storeName}. All rights reserved.
          </p>
          {hasCity && (
            <p className="text-brand-foreground/80 inline-flex items-center gap-1.5">
              <Heart aria-hidden="true" className="text-blush size-3.5" />
              Handmade with love in {siteConfig.city}
            </p>
          )}
        </Container>
      </div>
    </footer>
  );
}

function SocialLinks({
  hasInstagram,
  hasFacebook,
}: {
  hasInstagram: boolean;
  hasFacebook: boolean;
}) {
  if (!hasInstagram && !hasFacebook) {
    return null;
  }

  return (
    <div className="mt-5 flex flex-wrap items-center gap-2.5">
      {hasInstagram && (
        <SocialLink
          href={siteConfig.instagramUrl}
          label={`${siteConfig.storeName} on Instagram`}
        >
          <InstagramIcon />
        </SocialLink>
      )}
      {hasFacebook && (
        <SocialLink
          href={siteConfig.facebookUrl}
          label={`${siteConfig.storeName} on Facebook`}
        >
          <FacebookIcon />
        </SocialLink>
      )}
    </div>
  );
}

function SocialLink({
  href,
  label,
  children,
}: {
  href: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <a
      aria-label={label}
      className="text-brand-foreground/80 hover-fine:hover:text-brand-gold focus-visible:outline-gold-light border-brand-foreground/15 duration-interaction hover-fine:hover:border-brand-gold inline-flex size-11 items-center justify-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
      href={href}
      rel="noopener noreferrer"
      target="_blank"
    >
      {children}
    </a>
  );
}

function FooterLinkList({
  heading,
  links,
}: {
  heading: string;
  links: Array<{ href: string; label: string }>;
}) {
  return (
    <nav aria-label={heading} className="min-w-0">
      <h2 className="font-heading text-brand-foreground text-base font-semibold">
        {heading}
      </h2>
      <ul
        className={cn(
          "mt-3 grid gap-x-4 gap-y-1",
          links.length > MAX_SINGLE_COLUMN_LINKS && "grid-cols-2",
        )}
      >
        {links.map(({ href, label }) => (
          <li className="min-w-0" key={`${heading}-${href}`}>
            <Link
              className="text-brand-foreground/80 hover-fine:hover:text-brand-gold focus-visible:outline-gold-light duration-interaction hover-fine:hover:decoration-brand-gold inline-flex min-h-11 min-w-11 items-center rounded-sm text-sm wrap-anywhere underline-offset-4 transition-colors hover-fine:hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
              href={href}
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function InstagramIcon({
  className = "size-5",
}: {
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      viewBox="0 0 24 24"
    >
      <rect height="18" rx="5" width="18" x="3" y="3" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" fill="currentColor" r="1" stroke="none" />
    </svg>
  );
}

export function FacebookIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="currentColor"
      viewBox="0 0 24 24"
    >
      <path d="M14.5 8.5H17V5h-2.8c-2.3 0-3.7 1.5-3.7 3.9V11H8v3.2h2.5V21h3.2v-6.8h2.6l.4-3.2h-3V9.2c0-.5.2-.7.8-.7Z" />
    </svg>
  );
}
