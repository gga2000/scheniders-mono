"use client";

import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { TOPUP_QUEUE_KEY, type TopupQueueItem } from "@/lib/topup-queue";

/**
 * Puts what a receipt step answered (a claim, a note, a transfer number) on
 * that receipt in the queue the Payments page and the bell share, so it shows
 * at once; the queue is read again after each step all the same.
 */
export function useTopupRowPatch() {
  const queryClient = useQueryClient();
  return useCallback(
    (id: string, patch: (row: TopupQueueItem) => Partial<TopupQueueItem>) => {
      queryClient.setQueryData<TopupQueueItem[]>(TOPUP_QUEUE_KEY, (rows) =>
        rows?.map((row) => (row.id === id ? { ...row, ...patch(row) } : row)),
      );
    },
    [queryClient],
  );
}
