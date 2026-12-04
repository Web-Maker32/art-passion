import Link from "next/link";
import { AlertCircle, CheckCircle2, ChevronDown } from "lucide-react";
import type { LaunchChecklistItem } from "@/lib/queries/admin-dashboard";
import { SectionCard } from "@/components/admin/admin-cards";

/** Where the owner fixes each unfinished item. */
function nextStep(item: LaunchChecklistItem) {
  if (item.id === "samples") {
    return (
      <Link
        className="text-gold-text dark:text-gold-light focus-visible:outline-ring mt-0.5 flex min-h-11 w-fit items-center rounded-sm font-medium underline-offset-4 hover-fine:hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 sm:min-h-0"
        href="/admin/products?search=Sample%3A"
      >
        Review samples
      </Link>
    );
  }
  const hint =
    item.id === "content"
      ? "Finalise in site content"
      : item.id === "legal-review"
        ? "Tick it in lib/content/legal.ts once you have approved the text"
        : "Set in environment config";
  return (
    <span className="text-muted-foreground mt-0.5 block text-xs">{hint}</span>
  );
}

export function LaunchChecklistCard({
  items,
  draftCount = 0,
  className,
}: {
  items: readonly LaunchChecklistItem[];
  draftCount?: number;
  className?: string;
}) {
  const done = items.filter((item) => item.done).length;
  const percent = items.length ? Math.round((done / items.length) * 100) : 100;
  // Unfinished items first: they are what the owner needs to act on.
  const ordered = [...items].sort((a, b) => Number(a.done) - Number(b.done));

  const list = (
    <ul className="space-y-2.5">
      {ordered.map((item) => (
        <li className="flex items-start gap-3 text-sm" key={item.id}>
          {item.done ? (
            <CheckCircle2
              aria-hidden="true"
              className="text-status-delivered mt-0.5 size-4 shrink-0"
            />
          ) : (
            <AlertCircle
              aria-hidden="true"
              className="text-gold-text dark:text-gold-light mt-0.5 size-4 shrink-0"
            />
          )}
          <span className="min-w-0">
            <span className={item.done ? "text-muted-foreground" : undefined}>
              {item.label}
            </span>
            <span className="sr-only">
              {item.done ? " — done" : " — still to do"}
            </span>
            {!item.done && nextStep(item)}
          </span>
        </li>
      ))}
    </ul>
  );

  // Once everything is ready the list is folded away; it can still be opened.
  if (items.length > 0 && done === items.length) {
    return (
      <details
        className={`group/checklist bg-card h-fit rounded-[12px] border ${className ?? ""}`}
        data-testid="launch-checklist-complete"
      >
        <summary className="hover-fine:hover:bg-muted/40 flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-[12px] px-4 py-3 sm:px-5 [&::-webkit-details-marker]:hidden">
          <CheckCircle2
            aria-hidden="true"
            className="text-status-delivered size-5 shrink-0"
          />
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold">
              Launch checklist
            </span>
            <span className="text-muted-foreground block text-[13px]">
              All {items.length} ready
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className="text-muted-foreground size-5 shrink-0 transition-transform group-open/checklist:rotate-180 motion-reduce:transition-none"
          />
        </summary>
        <div className="border-t p-4 sm:p-5">{list}</div>
      </details>
    );
  }

  return (
    <SectionCard
      className={className}
      description={`${done} of ${items.length} ready`}
      title="Launch checklist"
    >
      <div
        aria-label="Launch readiness"
        aria-valuemax={items.length}
        aria-valuemin={0}
        aria-valuenow={done}
        aria-valuetext={`${done} of ${items.length} ready`}
        className="bg-muted mb-4 h-2 overflow-hidden rounded-full"
        role="progressbar"
      >
        <div
          className="bg-status-delivered h-full rounded-full"
          style={{ width: `${percent}%` }}
        />
      </div>
      {list}
      {draftCount > 0 && (
        <p className="text-muted-foreground mt-3 text-xs">
          You also have {draftCount}{" "}
          {draftCount === 1 ? "draft product" : "draft products"} not yet
          published.{" "}
          <Link
            className="focus-visible:outline-ring rounded-sm font-medium underline-offset-4 hover-fine:hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
            href="/admin/products?status=DRAFT"
          >
            View drafts
          </Link>
        </p>
      )}
    </SectionCard>
  );
}
