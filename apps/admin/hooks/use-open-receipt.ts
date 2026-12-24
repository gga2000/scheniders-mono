"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { TOPUP_QUEUE_KEY, type TopupQueueItem } from "@/lib/topup-queue";
import { decideOnDesk, openOnDesk, syncDesk, EMPTY_DESK } from "@/lib/receipt-desk";

/** How long the buttons of a receipt that opened by itself wait, so a press meant for the last one does nothing here. */
const REST_MS = 800;

/**
 * Which waiting receipt is open beside the list (lib/receipt-desk.ts holds the
 * rules): the oldest at first, then the one staff press, then the next by
 * itself once theirs is decided. A new read of the queue never changes it.
 */
export function useOpenReceipt(rows: TopupQueueItem[] | undefined) {
  const queryClient = useQueryClient();
  const [kept, setDesk] = useState(EMPTY_DESK);
  const desk = rows ? syncDesk(kept, rows) : kept;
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
    gone: rows !== undefined && openId !== null && !rows.some((row) => row.id === openId),
    open: (row: TopupQueueItem) => setDesk((now) => openOnDesk(now, row)),
    /** Puts a receipt that is gone away: the oldest one waiting opens, or none. */
    leave: () => setDesk((now) => ({ ...now, openId: null })),
    /** A decision went through: the receipt leaves the list at once, and the next one opens if it was the open one. */
    decided: async (id: string) => {
      // A read already on its way still holds the receipt and would put it back.
      await queryClient.cancelQueries({ queryKey: TOPUP_QUEUE_KEY });
      const before = queryClient.getQueryData<TopupQueueItem[]>(TOPUP_QUEUE_KEY) ?? [];
      queryClient.setQueryData<TopupQueueItem[]>(TOPUP_QUEUE_KEY, before.filter((row) => row.id !== id));
      setDesk((now) => decideOnDesk(now, before, id));
    },
  };
}
