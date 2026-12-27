"use client";

import { useCallback, useState } from "react";
import { useMoneyInDay } from "@/hooks/use-money-in-day";
import { receiptsDecided } from "@/lib/money-in-day";
import type { TopupDecision, TopupQueueItem } from "@/lib/topup-queue";
import type { DecidedReceipt } from "@/components/payments/stamp/receipt-paper";
import type { ReceiptFlight } from "@/components/payments/stamp/stamped-receipt";

/** The middle of the open receipt's photo, or null while it is not on screen. */
function photoSpot(id: string): ReceiptFlight["from"] | null {
  const box = document.querySelector(`[data-receipt="${id}"] [data-receipt-photo]`)?.getBoundingClientRect();
  return box && box.width > 0 ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null;
}

/**
 * Today's pile: how many receipts everybody decided, the last one decided
 * here, and the ones on their way to it. The count takes a receipt once it
 * lands, whether the day's own read holds it already or was made before it.
 */
export function useDoneReceipts() {
  const day = useMoneyInDay(null);
  const [flights, setFlights] = useState<readonly ReceiptFlight[]>([]);
  const [landed, setLanded] = useState<readonly DecidedReceipt[]>([]);

  const stamp = useCallback((row: TopupQueueItem, decision: TopupDecision) => {
    const { id, business_name, method, transfer_no } = row;
    const receipt: DecidedReceipt = {
      id, business_name, method, transfer_no,
      approved: decision.approve,
      amount: decision.approve ? decision.amount ?? row.amount_iqd : row.amount_iqd,
      at: Date.now(),
    };
    const from = photoSpot(id);
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? true;
    if (from && !still) setFlights((now) => [...now, { receipt, from }]);
    else setLanded((now) => [...now, receipt]);
  }, []);

  const land = useCallback((receipt: DecidedReceipt) => {
    setFlights((now) => now.filter((flight) => flight.receipt.id !== receipt.id));
    setLanded((now) => [...now, receipt]);
  }, []);

  const read = day.dataUpdatedAt;
  const missing = landed.filter((receipt) => receipt.at > read).length;
  const early = flights.filter((flight) => flight.receipt.at <= read).length;

  return {
    flights,
    stamp,
    land,
    top: landed.at(-1) ?? null,
    /** Null until the day is read. */
    count: day.data ? receiptsDecided(day.data) + missing - early : null,
  };
}
