"use client";
import { ErrorPanel } from "@/components/error-panel";

// Inside the (info) layout, so the header, footer and WhatsApp button stay.
export default function InfoError({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return <ErrorPanel retry={retry} withinChrome />;
}
