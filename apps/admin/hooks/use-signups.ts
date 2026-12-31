"use client";

import { useQuery } from "@tanstack/react-query";
import { adminFetch } from "@/lib/admin-fetch";
import { okOrLoadFailure } from "@/lib/load-failure";
import { signupsSchema } from "@/lib/signups";

export const SIGNUPS_KEY = ["admin", "signups"] as const;

/** The newest shops. Asked again each minute, and when the app comes back to the screen. */
export function useSignups() {
  return useQuery({
    queryKey: SIGNUPS_KEY,
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch("/api/signups"), "the sign-ups");
      return signupsSchema.parse(await res.json());
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}
