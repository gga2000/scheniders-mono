"use client";

import { useQuery } from "@tanstack/react-query";
import { adminFetch } from "@/lib/admin-fetch";
import { okOrLoadFailure, pollEvery } from "@/lib/load-failure";
import { statusAnswerSchema } from "@/lib/system-status-board";

/** The System status page's key: a visit there after the Dashboard opens with the answer in. */
export const SYSTEM_STATUS_KEY = ["admin", "system-status"] as const;

/** Whether every part of Fermi works (GET /api/system-status), read again every minute. */
export function useSystemStatus() {
  return useQuery({
    queryKey: SYSTEM_STATUS_KEY,
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch("/api/system-status"), "the system status");
      return statusAnswerSchema.parse(await res.json());
    },
    staleTime: 30_000,
    refetchInterval: pollEvery(60_000),
  });
}
