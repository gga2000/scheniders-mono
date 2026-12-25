"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { adminFetch } from "@/lib/admin-fetch";
import { okOrLoadFailure } from "@/lib/load-failure";
import { TOPUP_QUEUE_KEY, topupQueueItemSchema, type TopupQueueItem } from "@/lib/topup-queue";
import { SHELL_READ, useAfterPageReads } from "@/hooks/use-after-page-reads";

const responseSchema = z.object({ requests: z.array(topupQueueItemSchema) });

/** Shops waiting for our team to check a transfer receipt; refreshed every minute. */
export function useTopupRequests() {
  return useQuery({
    queryKey: TOPUP_QUEUE_KEY,
    meta: SHELL_READ,
    enabled: useAfterPageReads(),
    queryFn: async (): Promise<TopupQueueItem[]> => {
      const res = okOrLoadFailure(await adminFetch("/api/wallet-topup-requests"), "the payments");
      return responseSchema.parse(await res.json()).requests;
    },
    refetchInterval: 60_000,
  });
}
