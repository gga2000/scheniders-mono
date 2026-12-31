"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { adminFetch } from "@/lib/admin-fetch";
import { okOrLoadFailure } from "@/lib/load-failure";
import { unfinishedSignupsSchema } from "@/lib/unfinished-signups";

export const UNFINISHED_SIGNUPS_KEY = ["admin", "unfinished-signups"] as const;

/** People who left the sign-up after giving their number, for logins that may message them. */
export function useUnfinishedSignups(allowed: boolean) {
  return useQuery({
    queryKey: UNFINISHED_SIGNUPS_KEY,
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch("/api/trials/unfinished"), "the unfinished sign-ups");
      return z.object({ people: unfinishedSignupsSchema }).parse(await res.json()).people;
    },
    enabled: allowed,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}
