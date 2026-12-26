"use client";

import { useQuery } from "@tanstack/react-query";
import { adminFetch } from "@/lib/admin-fetch";
import { okOrLoadFailure, pollEvery } from "@/lib/load-failure";
import { MONEY_IN_DAY_KEY, moneyInDaySchema } from "@/lib/money-in-day";

/** Money in for one Baghdad day. Null is today, as the database counts it, read again each minute. */
export function useMoneyInDay(day: string | null) {
  return useQuery({
    queryKey: [...MONEY_IN_DAY_KEY, day ?? "today"],
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch(`/api/money-desk/today${day ? `?day=${day}` : ""}`), "the day's money");
      return moneyInDaySchema.parse(await res.json());
    },
    refetchInterval: day === null ? pollEvery(60_000) : false,
  });
}
