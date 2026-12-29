"use client";

import { useQuery } from "@tanstack/react-query";
import { adminFetch } from "@/lib/admin-fetch";
import { okOrLoadFailure, pollEvery } from "@/lib/load-failure";
import { anyBeingRead, RECEIPT_READS_KEY, receiptReadsSchema, type ReceiptReads } from "@/lib/receipt-reads";
import type { TopupQueueItem } from "@/lib/topup-queue";

const EVERY_MS = 60_000;
/** While a photo is being read, its answer is what the open receipt waits for. */
const WHILE_READING_MS = 5_000;

/**
 * What was read off the waiting receipts, and the ones added by themselves
 * that wait for a second look. `waiting`: the queue, on the page where staff
 * wait for a photo to be read.
 */
export function useReceiptReads(enabled: boolean, waiting: TopupQueueItem[] = []) {
  return useQuery<ReceiptReads>({
    queryKey: RECEIPT_READS_KEY,
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch("/api/receipt-reads"), "what was read off the receipts");
      return receiptReadsSchema.parse(await res.json());
    },
    enabled,
    refetchInterval: (query) => pollEvery(anyBeingRead(query.state.data, waiting, Date.now()) ? WHILE_READING_MS : EVERY_MS)(query),
  });
}
