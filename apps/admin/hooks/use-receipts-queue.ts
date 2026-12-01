"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { adminFetch } from "@/lib/admin-fetch";
import { okOrLoadFailure, pollEvery } from "@/lib/load-failure";
import { TOPUP_QUEUE_KEY, topupQueueItemSchema } from "@/lib/topup-queue";

const responseSchema = z.object({ requests: z.array(topupQueueItemSchema) });

/**
 * The transfer receipts waiting for the team (Fermi B3, money desk q1-q5),
 * read for the Receipts tab and its count in the tab's label, and again every
 * minute. The bell reads the same queue (TOPUP_QUEUE_KEY).
 */
export function useReceiptsQueue() {
  return useQuery({
    queryKey: TOPUP_QUEUE_KEY,
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch("/api/wallet-topup-requests"), "the payments");
      return responseSchema.parse(await res.json()).requests;
    },
    refetchInterval: pollEvery(60_000),
  });
}
