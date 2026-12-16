"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { adminFetch } from "@/lib/admin-fetch";
import { okOrLoadFailure, pollEvery } from "@/lib/load-failure";
import { findSchema, myWorkSchema } from "@/lib/my-work";

export const MY_WORK_KEY = ["admin", "my-work"] as const;

/**
 * One person's work today (GET /api/my-work). `person` is another staff
 * member's id when a super admin switches; null is the signed-in login.
 * Read again every minute: chats and receipts arrive all day.
 */
export function useMyWork(person: string | null) {
  return useQuery({
    queryKey: [...MY_WORK_KEY, person ?? "me"],
    queryFn: async () => {
      const path = person ? `/api/my-work?person=${encodeURIComponent(person)}` : "/api/my-work";
      const res = okOrLoadFailure(await adminFetch(path), "the work list");
      return myWorkSchema.parse(await res.json());
    },
    refetchInterval: pollEvery(60_000),
    placeholderData: keepPreviousData,
  });
}

/** The top search (GET /api/find): asked once the box holds `query`, kept while the next one loads. */
export function useFind(query: string, enabled: boolean) {
  return useQuery({
    queryKey: ["admin", "find", query],
    queryFn: async ({ signal }) => {
      const res = okOrLoadFailure(await adminFetch(`/api/find?q=${encodeURIComponent(query)}`, { signal }), "the search");
      return findSchema.parse(await res.json());
    },
    enabled,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
}
