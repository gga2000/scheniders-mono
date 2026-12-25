"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { RECEIPT_READS_KEY, type ReceiptReads } from "@/lib/receipt-reads";
import { decideOnDesk, deskReceipts, openOnDesk, secondLooks, syncDesk, EMPTY_DESK, type DeskReceipt } from "@/lib/receipt-desk";
import { TOPUP_QUEUE_KEY, type TopupQueueItem } from "@/lib/topup-queue";

/** How long the buttons of a receipt that opened by itself wait, so a press meant for the last one does nothing here. */
const REST_MS = 800;

/**
 * Which receipt is open beside the list (lib/receipt-desk.ts holds the
 * rules): the oldest waiting at first, then the one staff press, then the next
 * by itself once theirs is decided. A new read of the queue never changes it.
 */
export function useOpenReceipt(receipts: DeskReceipt[] | undefined) {
  const queryClient = useQueryClient();
  const [kept, setDesk] = useState(EMPTY_DESK);
  const desk = receipts ? syncDesk(kept, receipts) : kept;
  if (desk !== kept) setDesk(desk);

  const { openId, resting } = desk;
  useEffect(() => {
    if (!resting) return;
    const timer = setTimeout(() => setDesk((now) => (now.openId === openId ? { ...now, resting: false } : now)), REST_MS);
    return () => clearTimeout(timer);
  }, [resting, openId]);

  return {
    openId,
    /** The open receipt opened by itself a moment ago: its buttons wait. */
    resting,
    /** The receipts opened so far, each kept as it was left. */
    seen: desk.seen,
    /** The open receipt left the queue: a colleague decided it, or this login's own lost answer did. */
    gone: receipts !== undefined && openId !== null && !receipts.some((receipt) => receipt.id === openId),
    open: (receipt: DeskReceipt) => setDesk((now) => openOnDesk(now, receipt)),
    /** Puts a receipt that is gone away: the first one left opens, or none. */
    leave: () => setDesk((now) => ({ ...now, openId: null })),
    /** A decision went through: the receipt leaves the list at once, and the next one opens if it was the open one. */
    decided: async (id: string) => {
      // A read already on its way still holds the receipt and would put it back.
      await queryClient.cancelQueries({ queryKey: TOPUP_QUEUE_KEY });
      const waiting = queryClient.getQueryData<TopupQueueItem[]>(TOPUP_QUEUE_KEY) ?? [];
      const reads = queryClient.getQueryData<ReceiptReads>(RECEIPT_READS_KEY);
      queryClient.setQueryData<TopupQueueItem[]>(TOPUP_QUEUE_KEY, waiting.filter((row) => row.id !== id));
      if (reads) queryClient.setQueryData<ReceiptReads>(RECEIPT_READS_KEY, { ...reads, reads: reads.reads.filter((read) => read.id !== id) });
      setDesk((now) => decideOnDesk(now, deskReceipts(waiting, secondLooks(reads)), id));
    },
  };
}
