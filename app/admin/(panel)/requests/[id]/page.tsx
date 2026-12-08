import type { Metadata } from "next";
import Link from "next/link";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { requireAdmin } from "@/lib/admin-auth";
import { formatAdminDateTime } from "@/lib/admin-format";
import { getAdminCustomRequest } from "@/lib/custom-requests";
import {
  customRequestReplyMessage,
  formatNeededBy,
} from "@/lib/custom-request-display";
import { formatPrice } from "@/lib/format";
import { formatPakistaniMobile } from "@/lib/phone";
import { buildWhatsAppLink } from "@/lib/whatsapp";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { SectionCard } from "@/components/admin/admin-cards";
import { Chip } from "@/components/admin/chip";
import { GiftWrapBlock } from "@/components/admin/gift-wrap-block";
import { siteConfig } from "@/lib/site-config";
import { RequestStatusBadge } from "@/components/admin/request-status-badge";
import {
  CustomRequestStatusControl,
  DeleteCustomRequestButton,
} from "@/components/admin/custom-request-controls";
import { CustomRequestPhotos } from "@/components/admin/custom-request-photos";
import { buttonVariants } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";

export const metadata: Metadata = {
  title: "Request details",
  robots: { index: false, follow: false },
};

export const instant = false;

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex justify-between gap-4 py-1.5">
      <dt className="text-muted-foreground shrink-0">{label}</dt>
      <dd className="min-w-0 text-right font-medium break-words whitespace-pre-line">
        {value}
      </dd>
    </div>
  );
}

const contactLinkClass =
  "lift-sm press focus-visible:outline-ring inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md px-4 py-2 text-center font-semibold focus-visible:outline-2 focus-visible:outline-offset-2";

export default async function AdminRequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const request = await getAdminCustomRequest(id);

  if (!request) {
    return (
      <div className="space-y-4">
        <AdminPageHeader
          title="Request not found"
          description="It may have been deleted."
        />
        <Link
          className={buttonVariants({ variant: "outline" })}
          href="/admin/requests"
        >
          Back to requests
        </Link>
      </div>
    );
  }

  const whatsappMessage = customRequestReplyMessage(
    request.customerName,
    request.reference,
  );
  const whatsappHref = buildWhatsAppLink({
    number: request.customerPhone,
    message: whatsappMessage,
  });

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={request.reference}
        description={`Received ${formatAdminDateTime(request.createdAt)} (Asia/Karachi)`}
        actions={
          <>
            <RequestStatusBadge status={request.status} />
            <CopyButton label="Copy reference" text={request.reference} />
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <SectionCard title="Request">
            <dl className="divide-y text-sm">
              <DetailRow label="Item idea" value={request.itemIdea} />
              <DetailRow label="Quantity" value={request.quantity} />
              <DetailRow
                label="Colours / size"
                value={request.coloursSize ?? "—"}
              />
              <DetailRow
                label="Needed by"
                value={formatNeededBy(request.neededBy)}
              />
              <DetailRow
                label="Budget"
                value={
                  request.budget === null ? "—" : formatPrice(request.budget)
                }
              />
              <DetailRow label="Notes" value={request.notes ?? "—"} />
            </dl>
            <p className="text-muted-foreground mt-3 text-xs">
              A request is not an order. No price has been agreed.
            </p>
          </SectionCard>

          <GiftWrapBlock
            for="request"
            giftNote={request.giftNote}
            giftWrap={request.giftWrap}
            giftWrapFee={siteConfig.giftWrapFee}
          />

          <SectionCard
            title={
              request.images.length
                ? `Photos (${request.images.length})`
                : "Photos"
            }
          >
            <CustomRequestPhotos
              photos={request.images}
              reference={request.reference}
            />
          </SectionCard>

          <SectionCard title="Customer">
            <dl className="divide-y text-sm">
              <DetailRow label="Name" value={request.customerName} />
              <DetailRow
                label="Phone"
                value={formatPakistaniMobile(request.customerPhone)}
              />
              <DetailRow label="Email" value={request.customerEmail ?? "—"} />
            </dl>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {whatsappHref && (
                <a
                  className={`bg-primary text-primary-foreground hover-fine:hover:bg-primary-hover ${contactLinkClass}`}
                  href={whatsappHref}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <MessageCircle aria-hidden="true" className="size-4" />
                  WhatsApp
                </a>
              )}
              <a
                className={`border-border hover-fine:hover:bg-muted border ${contactLinkClass}`}
                href={`tel:${request.customerPhone}`}
              >
                <Phone aria-hidden="true" className="size-4" />
                Call
              </a>
              {request.customerEmail && (
                <a
                  className={`border-border hover-fine:hover:bg-muted border sm:col-span-2 ${contactLinkClass}`}
                  href={`mailto:${request.customerEmail}?subject=${encodeURIComponent(`Your custom order request ${request.reference}`)}`}
                >
                  <Mail aria-hidden="true" className="size-4" />
                  Email
                </a>
              )}
            </div>
          </SectionCard>
        </div>

        <aside className="order-first min-w-0 space-y-6 lg:order-none">
          <SectionCard title="Status">
            <CustomRequestStatusControl id={request.id} status={request.status} />
          </SectionCard>

          <SectionCard title="Owner email">
            {request.ownerNotifiedAt ? (
              <p className="text-sm">
                Sent {formatAdminDateTime(request.ownerNotifiedAt)}
              </p>
            ) : (
              <div className="space-y-2">
                <Chip tone="warning">Email not confirmed</Chip>
                <p className="text-muted-foreground text-sm">
                  The shop did not get confirmation that the notification
                  email was sent. The request is saved here either way.
                </p>
              </div>
            )}
          </SectionCard>

          <SectionCard title="Delete">
            <p className="text-muted-foreground mb-3 text-sm">
              Remove this request, the customer&apos;s details and any photos
              from the shop.
            </p>
            <DeleteCustomRequestButton
              id={request.id}
              reference={request.reference}
            />
          </SectionCard>
        </aside>
      </div>

      {/* Phones: replying stays one tap away while reading the request. */}
      <div className="bg-card shadow-card sticky bottom-0 z-10 -mx-4 flex gap-2 border-t p-3 lg:hidden">
        {whatsappHref && (
          <a
            aria-label={`Reply to ${request.customerName} on WhatsApp`}
            className={`bg-primary text-primary-foreground hover-fine:hover:bg-primary-hover ${contactLinkClass}`}
            href={whatsappHref}
            rel="noopener noreferrer"
            target="_blank"
          >
            <MessageCircle aria-hidden="true" className="size-4" />
            WhatsApp
          </a>
        )}
        <a
          aria-label={`Call ${request.customerName}`}
          className={`border-border hover-fine:hover:bg-muted border ${contactLinkClass}`}
          href={`tel:${request.customerPhone}`}
        >
          <Phone aria-hidden="true" className="size-4" />
          Call
        </a>
      </div>
    </div>
  );
}
