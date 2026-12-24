"use client";

import { useQuery } from "@tanstack/react-query";
import { SHELL_READ, useAfterPageReads } from "@/hooks/use-after-page-reads";
import { MY_WORK_KEY } from "@/hooks/use-my-work";
import { adminFetch } from "@/lib/admin-fetch";
import { okOrLoadFailure, pollEvery } from "@/lib/load-failure";
import { myWorkSchema } from "@/lib/my-work";

const FIVE_MINUTES = 5 * 60_000;

/**
 * The signed-in person's late calls and tasks for the bell: the My work page's
 * own answer, under its key, so ticking a task there changes the bell too. A
 * call is late by the day, not by the minute, so it is read every five
 * minutes, and again when the bell opens, not every minute as the page does.
 */
export function useBellWork() {
  return useQuery({
    queryKey: [...MY_WORK_KEY, "me"],
    meta: SHELL_READ,
    enabled: useAfterPageReads(),
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch("/api/my-work"), "the work list");
      return myWorkSchema.parse(await res.json());
    },
    staleTime: 60_000,
    refetchInterval: pollEvery(FIVE_MINUTES),
  });
}
