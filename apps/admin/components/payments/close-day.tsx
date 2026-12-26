"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { adminFetch } from "@/lib/admin-fetch";
import { okOrLoadFailure, pollEvery } from "@/lib/load-failure";
import { useT } from "@/lib/console-lang";
import { dayName } from "@/lib/format";
import { MONEY_CLOSE_KEY, moneyCloseSchema, type SaveClose } from "@/lib/money-close";
import { sendStep } from "@/lib/send-json";
import { SkeletonRows } from "@/components/shared/kit";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { CloseDayView } from "./close-day-view";

/** Close the day on the Today tab, for the day the tab shows (null is today). */
export function CloseDay({ day, onPickDay }: { day: string | null; onPickDay: (day: string) => void }) {
  const t = useT();
  const queryClient = useQueryClient();
  const what = t("the day's close", "سد اليوم");
  const read = useQuery({
    queryKey: [...MONEY_CLOSE_KEY, day ?? "today"],
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch(`/api/money-desk/close${day ? `?day=${day}` : ""}`), "the day's close");
      return moneyCloseSchema.parse(await res.json());
    },
    refetchInterval: pollEvery(60_000),
  });
  const save = useMutation({
    mutationFn: (body: SaveClose) =>
      sendStep(
        "/api/money-desk/close",
        body,
        "POST",
        t("The answer was lost. Press again: it is safe.", "ضاع الجواب. اضغط مرة ثانية، ماكو ضرر."),
        t("The day was not closed.", "اليوم ما انسد."),
      ),
    onSuccess: (_, { day: closed }) => {
      toast.success(t(`${dayName(closed)} is closed.`, `انسد ${dayName(closed, "ar")}.`));
      return queryClient.invalidateQueries({ queryKey: MONEY_CLOSE_KEY });
    },
    onError: (error) => toast.error(error.message),
  });

  if (read.isError && !read.data) {
    return <LoadError compact what={what} onRetry={() => read.refetch()} retrying={read.isFetching} error={read.error} />;
  }
  if (!read.data) return <SkeletonRows count={1} row="h-80" />;
  return (
    <>
      <StaleLine read={read} what={what} />
      <CloseDayView
        // A new day, or a close just saved, starts the boxes from its own figures.
        key={`${read.data.day}:${read.data.days.find((d) => d.day === read.data.day)?.close?.closed_at ?? "open"}`}
        data={read.data}
        onPickDay={onPickDay}
        onSave={(body) => save.mutate(body)}
        saving={save.isPending}
      />
    </>
  );
}
