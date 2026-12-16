"use client";

import { useQuery } from "@tanstack/react-query";
import { adminFetch } from "@/lib/admin-fetch";
import { WindowFactsSchema, type WindowFacts } from "@/lib/shop-window-facts";

/** Under the shop's own key, so every write that re-reads the shop re-reads these too. */
export const windowFactsKey = (shopId: string) => ["admin", "merchant", shopId, "window-facts"] as const;

/**
 * The shop window's four facts and its short-lived steps (a call still
 * changeable, money still takeable back). Read again every minute while the
 * window is open: the countdowns and "waiting 12 min" move on their own.
 */
export function useWindowFacts(shopId: string) {
  return useQuery<WindowFacts>({
    queryKey: windowFactsKey(shopId),
    queryFn: async () => {
      const res = await adminFetch(`/api/merchants/${shopId}/window/facts`);
      if (!res.ok) throw new Error("Could not load this shop's facts.");
      return WindowFactsSchema.parse(await res.json());
    },
    staleTime: 20_000,
    refetchInterval: 60_000,
  });
}
