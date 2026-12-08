import Link from "next/link";
import { Mail, MessageCircle, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "cn";
import { Callout } from "@/components/content/callout";
import { PageSection, PageShell } from "@/components/content/PageShell";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  legalLastUpdated,
  legalLastUpdatedIso,
  policyContact,
  policyContactText,
  type PolicyBlock,
  type PolicySection,
} from "@/lib/content/legal";
import { siteConfig } from "@/lib/site-config";
import { buildWhatsAppLink } from "@/lib/whatsapp";

export type PolicyPageSection = {
  id: string;
  heading: string;
  content: ReactNode;
};

const CONTACT_ID = "contact-us";
const CONTACT_HEADING = "How to contact us";

const focusRing =
  "focus-visible:outline-ring focus-visible:outline-2 focus-visible:outline-offset-2";

/** Renders **bold** markers in policy copy. */
export function PolicyText({ text }: { text: string }) {
  return text.split("**").map((part, index) =>
    index % 2 === 1 ? (
      <strong className="text-foreground font-semibold" key={index}>
        {part}
      </strong>
    ) : (
      part
    ),
  );
}

export function PolicyBlocks({ blocks }: { blocks: PolicyBlock[] }) {
  return blocks.map((block, index) => {
    if (block.type === "list") {
      return (
        <ul className="marker:text-gold-text list-disc space-y-2 pl-5" key={index}>
          {block.items.map((item) => (
            <li className="pl-1" key={item}>
              <PolicyText text={item} />
            </li>
          ))}
        </ul>
      );
    }
    if (block.type === "note") {
      return (
        <Callout icon={ShieldCheck} key={index} tone="warning">
          <p>
            <PolicyText text={block.text} />
          </p>
        </Callout>
      );
    }
    return (
      <p key={index}>
        <PolicyText text={block.text} />
      </p>
    );
  });
}

/** Turns structured policy sections from lib/content/legal into page sections. */
export function fromPolicySections(
  sections: PolicySection[],
): PolicyPageSection[] {
  return sections.map(({ id, heading, blocks }) => ({
    id,
    heading,
    content: <PolicyBlocks blocks={blocks} />,
  }));
}

function TableOfContents({
  entries,
}: {
  entries: Array<{ id: string; heading: string }>;
}) {
  return (
    <Card className="bg-muted/40 ring-border" size="sm">
      <CardHeader>
        <CardTitle className="text-gold-text text-xs font-semibold tracking-wide uppercase">
          On this page
        </CardTitle>
      </CardHeader>
      <CardContent>
        <nav aria-label="On this page">
          <ol className="marker:text-muted-foreground grid list-decimal gap-x-8 pl-5 text-sm sm:grid-cols-2">
            {entries.map(({ id, heading }) => (
              <li className="pl-1" key={id}>
                <a
                  className={cn(
                    "text-brand dark:text-gold-light hover-fine:hover:underline inline-block rounded-sm py-1.5 leading-5 font-medium underline-offset-4",
                    focusRing,
                  )}
                  href={`#${id}`}
                >
                  {heading}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </CardContent>
    </Card>
  );
}

function ContactCard({ whatsappMessage }: { whatsappMessage: string }) {
  const whatsapp = buildWhatsAppLink({
    number: siteConfig.whatsappNumber,
    message: whatsappMessage,
  });
  const { email } = policyContact();
  const button = (variant: "default" | "outline") =>
    cn(buttonVariants({ variant, size: "lg" }), focusRing, "w-full sm:w-auto");

  return (
    <section
      aria-labelledby={`${CONTACT_ID}-heading`}
      className="scroll-mt-28"
      id={CONTACT_ID}
    >
      <Card className="bg-brand/5 ring-gold/40 dark:bg-gold/10 gap-0 p-5 sm:p-6">
        <h2
          className="font-heading text-foreground text-h3 font-semibold"
          id={`${CONTACT_ID}-heading`}
        >
          {CONTACT_HEADING}
        </h2>
        <p className="text-muted-foreground mt-2 text-base leading-7 [overflow-wrap:anywhere]">
          {policyContactText()}
        </p>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          {whatsapp ? (
            <a
              className={button("default")}
              href={whatsapp}
              rel="noopener noreferrer"
              target="_blank"
            >
              <MessageCircle aria-hidden="true" className="size-5" />
              WhatsApp us
            </a>
          ) : null}
          {email ? (
            <a className={button("outline")} href={`mailto:${email}`}>
              <Mail aria-hidden="true" className="size-5" />
              Email us
            </a>
          ) : null}
          {!whatsapp && !email ? (
            <Link className={button("default")} href="/contact">
              Contact us
            </Link>
          ) : null}
        </div>
      </Card>
    </section>
  );
}

/**
 * Layout for the privacy, terms and shipping/exchange pages: title with the
 * policy date, a table of contents, the sections, and a contact card.
 */
export function PolicyPage({
  title,
  intro,
  sections,
  whatsappMessage,
}: {
  title: string;
  intro?: string;
  sections: PolicyPageSection[];
  whatsappMessage: string;
}) {
  const entries = [
    ...sections.map(({ id, heading }) => ({ id, heading })),
    { id: CONTACT_ID, heading: CONTACT_HEADING },
  ];

  return (
    <PageShell
      intro={intro}
      lastUpdated={legalLastUpdated}
      lastUpdatedIso={legalLastUpdatedIso}
      title={title}
    >
      <TableOfContents entries={entries} />
      {sections.map(({ id, heading, content }) => (
        <PageSection heading={heading} id={id} key={id}>
          {content}
        </PageSection>
      ))}
      <ContactCard whatsappMessage={whatsappMessage} />
    </PageShell>
  );
}
