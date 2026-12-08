import { Gift } from "lucide-react";
import { formatPrice } from "@/lib/format";
import { SectionCard } from "@/components/admin/admin-cards";

/**
 * The gift details of an order or custom request in one place for packing:
 * whether to wrap it, the fee, and the gift message to include. Shown only
 * when there is gift wrapping or a gift message. Older orders read as no
 * wrapping, Rs 0. A custom request has no charge yet ("for" = "request"):
 * the fee is added to the quote.
 */
export function GiftWrapBlock({
  giftWrap,
  giftWrapFee,
  giftNote,
  for: kind = "order",
}: {
  giftWrap: boolean;
  giftWrapFee: number;
  giftNote: string | null;
  for?: "order" | "request";
}) {
  if (!giftWrap && !giftNote) return null;
  return (
    <SectionCard title="Gift wrapping">
      <dl className="divide-y text-sm">
        <div className="flex justify-between gap-4 py-1.5">
          <dt className="text-muted-foreground">Gift wrap</dt>
          <dd className="font-medium">
            {giftWrap ? (
              <span className="bg-gold/15 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-semibold">
                <Gift
                  aria-hidden="true"
                  className="text-gold-text dark:text-gold-light size-3.5"
                />
                {kind === "request" ? "Yes, wrap it" : "Yes, wrap this order"}
              </span>
            ) : (
              "No"
            )}
          </dd>
        </div>
        <div className="flex justify-between gap-4 py-1.5">
          <dt className="text-muted-foreground">Fee</dt>
          <dd className="font-medium tabular-nums">
            {!giftWrap
              ? "None"
              : kind === "request"
                ? `${formatPrice(giftWrapFee)}, add it to the quote`
                : `${formatPrice(giftWrapFee)}, included in the total`}
          </dd>
        </div>
      </dl>
      <div className="mt-3">
        <p className="text-muted-foreground text-[13px]">Gift message</p>
        {giftNote ? (
          <blockquote className="border-gold/50 mt-1 border-l-2 pl-3 text-sm leading-6 break-words whitespace-pre-line">
            {giftNote}
          </blockquote>
        ) : (
          <p className="text-muted-foreground mt-1 text-sm">No gift message.</p>
        )}
      </div>
    </SectionCard>
  );
}
