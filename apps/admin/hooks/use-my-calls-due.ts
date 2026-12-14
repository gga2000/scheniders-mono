"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { adminFetch } from "@/lib/admin-fetch";
import { okOrLoadFailure, pollEvery } from "@/lib/load-failure";

/** Under the merchants key, so a change that reads the merchants again reads this too. */
export const MY_CALLS_DUE_KEY = ["admin", "merchants", "calls-due"] as const;

const myCallsDueSchema = z.object({ count: z.number().int().min(0) });

/**
 * How many of the signed-in person's shops have a support call due today or
 * late (GET /api/merchants/calls-due): the "My calls due" badge. Read again
 * every five minutes, as the support desk plans new tasks that often.
 */
export function useMyCallsDue() {
  return useQuery({
    queryKey: MY_CALLS_DUE_KEY,
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch("/api/merchants/calls-due"), "your calls due");
      return myCallsDueSchema.parse(await res.json()).count;
    },
    refetchInterval: pollEvery(5 * 60_000),
  });
}
