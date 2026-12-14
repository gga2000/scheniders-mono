"use client";

import { useQuery } from "@tanstack/react-query";
import { adminFetch } from "@/lib/admin-fetch";
import type { DeskAnswer, DeskShop } from "@/lib/subscription-desk";

/**
 * One shop's row of the Subscriptions desk: its money state, its 30 days of
 * orders and fees, its named staff member and the last call. The shop window
 * reads it beside the shop record, so the window and the Subscriptions view
 * say the same state. Found by the shop's number; null when the desk does not
 * list the shop.
 */
export function useDeskShop(shopId: string, code: string | null) {
  return useQuery<DeskShop | null>({
    queryKey: ["admin", "merchant", shopId, "desk-row", code],
    queryFn: async () => {
      const res = await adminFetch(`/api/merchants/subscriptions?page=1&search=${encodeURIComponent(code ?? "")}`);
      if (!res.ok) throw new Error("Failed to read the shop's subscription state");
      const answer = (await res.json()) as DeskAnswer;
      return answer.shops.find((shop) => shop.id === shopId) ?? null;
    },
    staleTime: 30_000,
    enabled: !!shopId && !!code,
  });
}
