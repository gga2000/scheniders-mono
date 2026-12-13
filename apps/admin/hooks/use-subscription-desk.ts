"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { adminFetch } from "@/lib/admin-fetch";
import { deskKey, deskParams, type DeskAnswer, type DeskFilters } from "@/lib/subscription-desk";

/** The Subscriptions view's one read. The last page stays up while the next loads, so chips do not blink to dashes. */
export function useSubscriptionDesk(filters: DeskFilters) {
  return useQuery<DeskAnswer>({
    queryKey: deskKey(filters),
    queryFn: async () => {
      const res = await adminFetch(`/api/merchants/subscriptions?${deskParams(filters).toString()}`);
      if (!res.ok) throw new Error("Failed to read the subscriptions");
      return res.json();
    },
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}
