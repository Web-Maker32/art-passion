"use client";
import { ErrorPanel } from "@/components/error-panel";

// Inside the (shop) layout, so the header, footer and WhatsApp button stay.
export default function ShopError({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return <ErrorPanel retry={retry} withinChrome />;
}
