import Link from "next/link";
import { Camera, ChevronRight, MessageCircle } from "lucide-react";
import type { CustomRequestStatus } from "@/generated/prisma/client";
import { formatAdminDateTime } from "@/lib/admin-format";
import {
  customRequestReplyMessage,
  formatNeededBy,
} from "@/lib/custom-request-display";
import { buildWhatsAppLink } from "@/lib/whatsapp";
import { Chip } from "@/components/admin/chip";
import { RequestStatusBadge } from "@/components/admin/request-status-badge";

export type CustomRequestCardRow = {
  id: string;
  createdAt: Date;
  reference: string;
  status: CustomRequestStatus;
  customerName: string;
  customerPhone: string;
  /** Null on requests from the older form. */
  productType?: string | null;
  itemIdea: string;
  quantity: number;
  neededBy: Date | null;
  ownerNotifiedAt: Date | null;
  /** Optional so older callers and tests keep working; false when absent. */
  giftWrap?: boolean;
  _count: { images: number };
};

export function requestReplyHref(row: {
  customerName: string;
  customerPhone: string;
  reference: string;
}): string | null {
  return buildWhatsAppLink({
    number: row.customerPhone,
    message: customRequestReplyMessage(row.customerName, row.reference),
  });
}

/** What the customer wants, in one line: "Felt book: an ABC book". */
export function requestSummary(row: {
  productType?: string | null;
  itemIdea: string;
}): string {
  return row.productType ? `${row.productType}: ${row.itemIdea}` : row.itemIdea;
}

export function photoCountLabel(count: number): string {
  return count === 1 ? "1 photo" : `${count} photos`;
}

const actionClass =
  "press focus-visible:outline-ring inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2";

/**
 * A custom request as a phone-sized card: who, what, when, how many photos,
 * and the two things the owner does next: reply on WhatsApp or open it.
 */
export function CustomRequestCard({ row }: { row: CustomRequestCardRow }) {
  const replyHref = requestReplyHref(row);
  const photos = row._count.images;
  return (
    <article
      aria-labelledby={`request-${row.id}-title`}
      className="bg-card shadow-card rounded-[12px] border p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3
            className="font-mono text-sm font-semibold"
            id={`request-${row.id}-title`}
          >
            {row.reference}
          </h3>
          <p className="text-muted-foreground text-xs">
            {formatAdminDateTime(row.createdAt)}
          </p>
        </div>
        <span className="flex shrink-0 flex-wrap justify-end gap-1.5">
          <RequestStatusBadge status={row.status} />
          {row.giftWrap && <Chip tone="gold">Gift wrap</Chip>}
          {!row.ownerNotifiedAt && <Chip tone="warning">Email not confirmed</Chip>}
        </span>
      </div>

      <p className="mt-3 font-semibold">{row.customerName}</p>
      <p className="text-muted-foreground mt-0.5 line-clamp-2 text-sm leading-6 break-words">
        {requestSummary(row)}
      </p>

      <dl className="text-muted-foreground mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <div className="flex gap-1">
          <dt>Qty</dt>
          <dd className="text-foreground font-medium tabular-nums">
            {row.quantity}
          </dd>
        </div>
        <div className="flex gap-1">
          <dt>Needed by</dt>
          <dd className="text-foreground font-medium">
            {formatNeededBy(row.neededBy)}
          </dd>
        </div>
        <div className="flex items-center gap-1">
          <dt>
            <Camera aria-hidden="true" className="size-3.5" />
            <span className="sr-only">Photos</span>
          </dt>
          <dd className="text-foreground font-medium">{photoCountLabel(photos)}</dd>
        </div>
      </dl>

      <div className="mt-4 flex gap-2">
        {replyHref && (
          <a
            aria-label={`Reply to ${row.customerName} on WhatsApp`}
            className={`bg-primary text-primary-foreground hover-fine:hover:bg-primary-hover ${actionClass}`}
            href={replyHref}
            rel="noopener noreferrer"
            target="_blank"
          >
            <MessageCircle aria-hidden="true" className="size-4" />
            WhatsApp
          </a>
        )}
        <Link
          aria-label={`Open request ${row.reference}`}
          className={`border-border hover-fine:hover:bg-muted border ${actionClass}`}
          href={`/admin/requests/${row.id}`}
        >
          Open
          <ChevronRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
    </article>
  );
}
