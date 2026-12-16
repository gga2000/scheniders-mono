"use client";

import { useQuery } from "@tanstack/react-query";
import { adminFetch } from "@/lib/admin-fetch";
import { goalAnswerSchema } from "@/lib/grow";
import { okOrLoadFailure } from "@/lib/load-failure";

export const PAYING_GOAL_KEY = ["admin", "paying-goal"] as const;

/** The paying-shops goal with today's count and the count four weeks ago (any admin may read it). */
export function usePayingGoal() {
  return useQuery({
    queryKey: PAYING_GOAL_KEY,
    queryFn: async () => goalAnswerSchema.parse(await okOrLoadFailure(await adminFetch("/api/grow/goal"), "the goal").json()),
    staleTime: 60_000,
  });
}
