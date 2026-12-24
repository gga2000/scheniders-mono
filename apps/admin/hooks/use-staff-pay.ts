"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminFetch } from "@/lib/admin-fetch";
import { markPaidAnswerSchema, staffPayMonthSchema, type MarkPaid, type StaffPayMonth } from "@/lib/staff-pay";
import { okOrLoadFailure } from "@/lib/load-failure";
import { sendStep } from "@/lib/send-json";

const MONTH_KEY = ["admin-staff-pay-month"] as const;

/** Each person's staff pay of one Baghdad month, "2026-12". */
export function useStaffPayMonth(month: string) {
  return useQuery<StaffPayMonth>({
    queryKey: [...MONTH_KEY, month],
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch(`/api/staff-pay?month=${month}`), "this month's staff pay");
      return staffPayMonthSchema.parse(await res.json());
    },
    staleTime: 30_000,
  });
}

const LOST = "No answer came back, so this may have been recorded. Pressing again is safe: it is recorded once.";

/** Mark a person's month as paid, or take the mark back. Either way the months are read again. */
export function useStaffPayPaid() {
  const queryClient = useQueryClient();
  const reread = () => queryClient.invalidateQueries({ queryKey: MONTH_KEY });
  const mark = useMutation({
    mutationFn: async (ask: MarkPaid) =>
      markPaidAnswerSchema.parse(await sendStep<unknown>("/api/staff-pay/paid", ask, "POST", LOST)),
    onSettled: reread,
  });
  const undo = useMutation({
    mutationFn: (paymentId: string) => sendStep<unknown>(`/api/staff-pay/paid/${paymentId}`, {}, "DELETE", LOST),
    onSettled: reread,
  });
  return { mark, undo };
}
