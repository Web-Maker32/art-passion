import type { Metadata } from "next";
import Link from "next/link";
import { io } from "next/cache";
import { MessageCircle, MessageSquareText } from "lucide-react";
import type { CustomRequestStatus } from "@/generated/prisma/client";
import { requireAdmin } from "@/lib/admin-auth";
import { formatAdminDateTime } from "@/lib/admin-format";
import {
  ADMIN_REQUEST_SEARCH_MAX_LENGTH,
  ADMIN_REQUESTS_PAGE_SIZE,
  CUSTOM_REQUEST_STATUSES,
  listAdminCustomRequests,
} from "@/lib/custom-requests";
import {
  customRequestStatusLabels,
  formatNeededBy,
} from "@/lib/custom-request-display";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { TableCard } from "@/components/admin/admin-cards";
import { AdminEmptyState } from "@/components/admin/admin-empty-state";
import { AdminSearchInput } from "@/components/admin/admin-search-input";
import { Chip } from "@/components/admin/chip";
import { RequestStatusBadge } from "@/components/admin/request-status-badge";
import {
  CustomRequestCard,
  requestReplyHref,
  requestSummary,
} from "@/components/admin/custom-request-card";
import { StatusTabs } from "@/components/admin/status-tabs";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const metadata: Metadata = {
  title: "Custom requests",
  robots: { index: false, follow: false },
};

// requireAdmin() reads the session cookie; render at request time.
export const instant = false;

type SearchParams = Promise<{
  status?: string | string[];
  page?: string | string[];
  search?: string | string[];
}>;

function firstString(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function hrefFor(
  status: CustomRequestStatus | null,
  page = 1,
  search = "",
): string {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (search) params.set("search", search);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/admin/requests?${query}` : "/admin/requests";
}

function ReplyLink({
  row,
}: {
  row: { customerName: string; customerPhone: string; reference: string };
}) {
  const href = requestReplyHref(row);
  if (!href) return null;
  return (
    <a
      aria-label={`Reply to ${row.customerName} on WhatsApp`}
      className={buttonVariants({ size: "sm", variant: "outline" })}
      href={href}
      rel="noopener noreferrer"
      target="_blank"
    >
      <MessageCircle aria-hidden="true" data-icon="inline-start" />
      WhatsApp
    </a>
  );
}

export default async function AdminRequestsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await requireAdmin();
  await io();
  const params = await searchParams;
  const rawStatus = firstString(params.status);
  const status = (CUSTOM_REQUEST_STATUSES as readonly string[]).includes(
    rawStatus,
  )
    ? (rawStatus as CustomRequestStatus)
    : null;
  const page = Math.max(1, Number.parseInt(firstString(params.page), 10) || 1);
  const search = firstString(params.search)
    .trim()
    .slice(0, ADMIN_REQUEST_SEARCH_MAX_LENGTH);
  const { rows, total, counts } = await listAdminCustomRequests({
    status,
    page,
    search,
  });
  const allCount = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const totalPages = Math.max(1, Math.ceil(total / ADMIN_REQUESTS_PAGE_SIZE));

  const tabs = [
    {
      value: "ALL",
      href: hrefFor(null, 1, search),
      label: "All",
      count: allCount,
      active: status === null,
    },
    ...CUSTOM_REQUEST_STATUSES.map((value) => ({
      value,
      href: hrefFor(value, 1, search),
      label: customRequestStatusLabels[value],
      count: counts[value],
      active: status === value,
    })),
  ];

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Custom requests"
        description="Requests sent from the custom order page, newest first. A request is not an order and has no agreed price."
      />

      <form
        action="/admin/requests"
        className="bg-card flex flex-col gap-3 rounded-[12px] border p-4 sm:flex-row sm:items-end"
        method="get"
        role="search"
      >
        {status && <input name="status" type="hidden" value={status} />}
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <label className="text-[13px] font-medium" htmlFor="requests-search">
            Search
          </label>
          <AdminSearchInput
            defaultValue={search}
            id="requests-search"
            maxLength={ADMIN_REQUEST_SEARCH_MAX_LENGTH}
            name="search"
            placeholder="Reference, name or phone"
          />
        </div>
        <div className="flex gap-2">
          <Button className="min-h-11" type="submit">
            Search
          </Button>
          {search && (
            <Link
              className={buttonVariants({
                className: "min-h-11",
                variant: "outline",
              })}
              href={hrefFor(status)}
            >
              Clear
            </Link>
          )}
        </div>
      </form>

      <StatusTabs ariaLabel="Filter requests by status" itemNoun="request" tabs={tabs} />

      {rows.length === 0 ? (
        <TableCard>
          <AdminEmptyState
            description={
              search
                ? "No requests match your search. Check the reference, name or phone number."
                : status
                  ? "No requests have this status."
                  : "Requests sent from the custom order page appear here."
            }
            icon={MessageSquareText}
            title="No custom requests"
          />
        </TableCard>
      ) : (
        <>
        <ul aria-label="Custom requests" className="space-y-3 md:hidden">
          {rows.map((row) => (
            <li key={row.id}>
              <CustomRequestCard row={row} />
            </li>
          ))}
        </ul>
        <TableCard className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Reference</TableHead>
                <TableHead>Received</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Item idea</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead>Needed by</TableHead>
                <TableHead className="text-right">Photos</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Reply</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    <Link
                      className="text-foreground focus-visible:outline-ring rounded-sm font-mono font-semibold underline-offset-4 hover-fine:hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                      href={`/admin/requests/${row.id}`}
                    >
                      {row.reference}
                    </Link>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {formatAdminDateTime(row.createdAt)}
                  </TableCell>
                  <TableCell>{row.customerName}</TableCell>
                  <TableCell className="max-w-64 truncate">
                    {requestSummary(row)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.quantity}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {formatNeededBy(row.neededBy)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row._count.images}
                  </TableCell>
                  <TableCell>
                    <span className="flex flex-wrap gap-1.5">
                      <RequestStatusBadge status={row.status} />
                      {!row.ownerNotifiedAt && (
                        <Chip tone="warning">Email not confirmed</Chip>
                      )}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <ReplyLink row={row} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableCard>
        </>
      )}

      {totalPages > 1 && (
        <nav
          aria-label="Request pages"
          className="flex items-center justify-between gap-3"
        >
          {page > 1 ? (
            <Link
              className={buttonVariants({ variant: "outline" })}
              href={hrefFor(status, page - 1, search)}
            >
              Previous
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted-foreground text-sm">
            Page {page} of {totalPages}
          </span>
          {page < totalPages ? (
            <Link
              className={buttonVariants({ variant: "outline" })}
              href={hrefFor(status, page + 1, search)}
            >
              Next
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
