"use client";

import { useQuery } from "@tanstack/react-query";
import { adminFetch } from "@/lib/admin-fetch";
import { okOrLoadFailure, pollEvery } from "@/lib/load-failure";
import { RECEIPT_READS_KEY, receiptReadsSchema } from "@/lib/receipt-reads";

/** What was read off the waiting receipts, and the ones added by themselves that wait for a second look. */
export function useReceiptReads(enabled: boolean) {
  return useQuery({
    queryKey: RECEIPT_READS_KEY,
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch("/api/receipt-reads"), "what was read off the receipts");
      return receiptReadsSchema.parse(await res.json());
    },
    enabled,
    refetchInterval: pollEvery(60_000),
  });
}
