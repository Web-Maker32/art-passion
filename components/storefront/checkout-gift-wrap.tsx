"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { formatPrice } from "@/lib/format";

/**
 * Shares the gift wrapping choice between the checkout form and the order
 * summaries (mobile panel and desktop aside), so the totals update as soon as
 * the box is ticked. Display only: the server recalculates the fee from
 * GIFT_WRAP_FEE when the order is placed and never trusts a client amount.
 */
type GiftWrapState = {
  fee: number;
  giftWrap: boolean;
  setGiftWrap: (value: boolean) => void;
};

const GiftWrapContext = createContext<GiftWrapState | null>(null);

export function GiftWrapProvider({
  fee,
  children,
}: {
  fee: number;
  children: ReactNode;
}) {
  const [giftWrap, setGiftWrap] = useState(false);
  return (
    <GiftWrapContext.Provider value={{ fee, giftWrap, setGiftWrap }}>
      {children}
    </GiftWrapContext.Provider>
  );
}

/** Outside a provider (for example, in isolated tests) nothing is shared. */
export function useGiftWrap(): GiftWrapState | null {
  return useContext(GiftWrapContext);
}

/** The gift wrap row (when chosen) and the total for an order summary. */
export function CheckoutTotalRows({ baseTotal }: { baseTotal: number }) {
  const state = useGiftWrap();
  const wrapFee = state?.giftWrap ? state.fee : 0;
  return (
    <>
      {wrapFee > 0 && (
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Gift wrapping</dt>
          <dd className="font-semibold">{formatPrice(wrapFee)}</dd>
        </div>
      )}
      <div className="border-silver flex justify-between gap-4 border-t pt-3 text-base font-bold">
        <dt>Total</dt>
        <dd aria-live="polite">{formatPrice(baseTotal + wrapFee)}</dd>
      </div>
    </>
  );
}

/** The total shown in the collapsed mobile summary heading. */
export function CheckoutTotalAmount({ baseTotal }: { baseTotal: number }) {
  const state = useGiftWrap();
  const wrapFee = state?.giftWrap ? state.fee : 0;
  return <>{formatPrice(baseTotal + wrapFee)}</>;
}
