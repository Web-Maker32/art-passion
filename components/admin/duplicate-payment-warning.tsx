import Link from "next/link";
import { TriangleAlert } from "lucide-react";

/**
 * Warns the owner when this order's transaction ID was also used on other
 * orders. It does not block anything: one transfer can pay two orders, but it
 * is worth checking before marking the order paid.
 */
export function DuplicatePaymentWarning({
  orderNumbers,
}: {
  orderNumbers: string[];
}) {
  if (orderNumbers.length === 0) return null;
  return (
    <div
      className="border-destructive/30 bg-destructive/10 mt-3 flex items-start gap-2 rounded-[8px] border p-3 text-sm"
      role="alert"
    >
      <TriangleAlert
        aria-hidden="true"
        className="text-destructive mt-0.5 size-4 shrink-0"
      />
      <div>
        <p className="font-semibold">
          This transaction ID was also used on{" "}
          {orderNumbers.length === 1
            ? "another order"
            : `${orderNumbers.length} other orders`}
          .
        </p>
        <p className="text-muted-foreground mt-1">
          Check the payment before marking this order paid:{" "}
          {orderNumbers.map((orderNumber, index) => (
            <span key={orderNumber}>
              {index > 0 && ", "}
              <Link
                className="text-foreground font-semibold underline underline-offset-2"
                href={`/admin/orders/${encodeURIComponent(orderNumber)}`}
              >
                {orderNumber}
              </Link>
            </span>
          ))}
        </p>
      </div>
    </div>
  );
}
