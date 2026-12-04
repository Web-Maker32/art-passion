"use client";

import { ErrorPanel } from "@/components/error-panel";

export default function PackingSlipError({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return <ErrorPanel admin retry={retry} />;
}
