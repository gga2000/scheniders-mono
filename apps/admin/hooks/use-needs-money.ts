"use client";

import { useQuery } from "@tanstack/react-query";
import { adminFetch } from "@/lib/admin-fetch";
import { okOrLoadFailure, pollEvery } from "@/lib/load-failure";
import { NEEDS_MONEY_KEY, needsMoneyListSchema } from "@/lib/needs-money";

/**
 * The shops that need money (money desk n1), read once for the Needs money
 * tab and its count in the tab's label, and again every five minutes.
 */
export function useNeedsMoney() {
  return useQuery({
    queryKey: NEEDS_MONEY_KEY,
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch("/api/money-desk/needs-money"), "the shops that need money");
      return needsMoneyListSchema.parse(await res.json());
    },
    refetchInterval: pollEvery(5 * 60_000),
  });
}
