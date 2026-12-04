import { cn } from "cn";
import { TableCard } from "@/components/admin/admin-cards";

/**
 * Loading placeholders that mirror the real card/table layout. The shared
 * skeleton-shimmer utility animates the .bg-muted blocks and is disabled for
 * reduced-motion users.
 */
export function AdminTableSkeleton({
  rows = 6,
  className,
}: {
  rows?: number;
  className?: string;
}) {
  return (
    <TableCard
      aria-label="Loading"
      className={cn("skeleton-shimmer", className)}
      role="status"
    >
      <div aria-hidden="true">
        <div className="bg-muted/60 flex h-11 items-center gap-4 border-b px-4">
          <div className="bg-muted h-2.5 w-24 rounded-full" />
          <div className="bg-muted h-2.5 w-20 rounded-full" />
          <div className="bg-muted ml-auto h-2.5 w-16 rounded-full" />
        </div>
        {Array.from({ length: rows }, (_, index) => (
          <div
            className="flex h-16 items-center gap-4 border-b px-4 last:border-b-0"
            key={index}
          >
            <div className="bg-muted size-8 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="bg-muted h-3 w-1/3 min-w-24 rounded-full" />
              <div className="bg-muted h-2.5 w-1/4 min-w-16 rounded-full" />
            </div>
            <div className="bg-muted h-6 w-20 shrink-0 rounded-full" />
            <div className="bg-muted hidden h-3 w-14 shrink-0 rounded-full sm:block" />
          </div>
        ))}
      </div>
    </TableCard>
  );
}

export function AdminStatCardSkeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "skeleton-shimmer bg-card rounded-[12px] border p-4",
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <div className="bg-muted size-9 rounded-[8px]" />
        <div className="bg-muted h-3 w-20 rounded-full" />
      </div>
      <div className="bg-muted mt-4 h-7 w-16 rounded-md" />
      <div className="bg-muted mt-3 h-2.5 w-24 rounded-full" />
    </div>
  );
}
function HeaderSkeleton() {
  return (
    <div aria-hidden="true" className="skeleton-shimmer space-y-2">
      <div className="bg-muted h-7 w-48 rounded-md" />
      <div className="bg-muted h-4 w-72 max-w-full rounded-full" />
    </div>
  );
}

function CardSkeleton({ lines = 4 }: { lines?: number }) {
  return (
    <div
      aria-hidden="true"
      className="skeleton-shimmer bg-card space-y-3 rounded-[12px] border p-4 sm:p-5"
    >
      <div className="bg-muted h-4 w-32 rounded-full" />
      {Array.from({ length: lines }, (_, index) => (
        <div
          className="bg-muted h-3 rounded-full"
          key={index}
          style={{ width: `${90 - index * 12}%` }}
        />
      ))}
    </div>
  );
}

/** A list page: header, filter bar, cards on phones and a table above. */
export function AdminListPageSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true" aria-label={label} className="space-y-6" role="status">
      <HeaderSkeleton />
      <div
        aria-hidden="true"
        className="skeleton-shimmer bg-card h-20 rounded-[12px] border"
      />
      <div className="space-y-3 md:hidden">
        {Array.from({ length: 3 }, (_, index) => (
          <CardSkeleton key={index} lines={3} />
        ))}
      </div>
      <AdminTableSkeleton className="hidden md:block" rows={6} />
    </div>
  );
}

/** A detail page: header, main column and a side column. */
export function AdminDetailPageSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true" aria-label={label} className="space-y-6" role="status">
      <HeaderSkeleton />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <CardSkeleton lines={5} />
          <CardSkeleton lines={4} />
        </div>
        <div className="order-first space-y-6 lg:order-none">
          <CardSkeleton lines={2} />
          <CardSkeleton lines={3} />
        </div>
      </div>
    </div>
  );
}

/** A form page: header and stacked form sections. */
export function AdminFormPageSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true" aria-label={label} className="space-y-6" role="status">
      <HeaderSkeleton />
      <CardSkeleton lines={4} />
      <CardSkeleton lines={3} />
      <CardSkeleton lines={3} />
    </div>
  );
}
