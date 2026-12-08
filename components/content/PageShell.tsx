import type { ReactNode } from "react";

/**
 * Shared shell for informational pages: consistent width, eyebrow, heading,
 * intro and vertical rhythm. Sections use the same heading tokens everywhere.
 */
export function PageShell({
  eyebrow = "Art Passion",
  title,
  intro,
  lastUpdated,
  lastUpdatedIso,
  wide = false,
  children,
}: {
  eyebrow?: string;
  title: string;
  intro?: string;
  lastUpdated?: string;
  /** Machine-readable form of lastUpdated, e.g. 2026-12-08. */
  lastUpdatedIso?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <article
      className={`mx-auto w-full ${wide ? "max-w-5xl" : "max-w-3xl"} px-4 py-12 sm:px-6 lg:py-16`}
    >
      <p className="text-gold-text text-sm font-semibold tracking-wide uppercase">
        {eyebrow}
      </p>
      <h1 className="font-heading text-foreground text-h1 mt-3 font-bold text-balance">
        {title}
      </h1>
      {lastUpdated ? (
        <p className="text-muted-foreground mt-3 text-sm">
          Last updated:{" "}
          <time
            className="text-foreground font-medium"
            dateTime={lastUpdatedIso}
          >
            {lastUpdated}
          </time>
        </p>
      ) : null}
      {intro ? (
        <p className="text-muted-foreground mt-4 text-lg leading-8">{intro}</p>
      ) : null}
      <div
        aria-hidden="true"
        className="bg-gold-teal-gradient mt-6 h-0.5 w-14 rounded-full"
      />
      <div className="mt-8 space-y-10">{children}</div>
    </article>
  );
}

export function PageSection({
  heading,
  children,
  id,
}: {
  heading: string;
  children: ReactNode;
  id?: string;
}) {
  const headingId = id ? `${id}-heading` : undefined;
  return (
    <section aria-labelledby={headingId} className="scroll-mt-28" id={id}>
      <h2
        className="font-heading text-foreground text-h3 font-semibold text-balance"
        id={headingId}
      >
        {heading}
      </h2>
      <div className="text-muted-foreground mt-3 space-y-3 leading-7">
        {children}
      </div>
    </section>
  );
}
