"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { LoadFailedLine } from "@/components/shared/load-failed-line";
import { useCan } from "@/hooks/use-admin-auth";
import { useLiveTick } from "@/hooks/use-live-tick";
import { useStaffTexts } from "@/hooks/use-staff-texts";
import { adminFetch } from "@/lib/admin-fetch";
import { useT } from "@/lib/console-lang";
import { okOrLoadFailure } from "@/lib/load-failure";
import { trialNumbersSchema } from "@/lib/trial-numbers";
import { trialReminderRowsSchema } from "@/lib/trial-reminders";
import { trialTracksSchema } from "@/lib/trial-tracks";
import { TRIAL_TOOLS_KEY } from "./exit-reason-picker";
import { TrialToolsView, type Part } from "./trial-tools-view";

function part<T>(
  read: { data: T | undefined; isError: boolean; error: unknown; refetch: () => unknown; isFetching: boolean },
  what: string,
): Part<T> | null {
  if (read.data !== undefined) return { data: read.data };
  if (!read.isError) return null;
  return {
    failed: (
      <LoadFailedLine
        what={what}
        error={read.error}
        onRetry={() => read.refetch()}
        retrying={read.isFetching}
        className="pastel-card px-5 py-4"
      />
    ),
  };
}

/**
 * Reads the trial tools (tracks, the month's numbers, the reminders) and
 * draws TrialToolsView. Each part has its own read, so one that fails shows
 * its red line and the others stay.
 */
export function TrialToolsSection() {
  const t = useT();
  const tick = useLiveTick(60_000);
  const now = useMemo(() => new Date(tick), [tick]);
  const can = useCan();
  const { overrides } = useStaffTexts();

  const tracks = useQuery({
    queryKey: [...TRIAL_TOOLS_KEY, "tracks"],
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch("/api/trials/tracks"), "the trial tracks");
      return z.object({ tracks: trialTracksSchema }).parse(await res.json()).tracks;
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  const numbers = useQuery({
    queryKey: [...TRIAL_TOOLS_KEY, "numbers"],
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch("/api/trials/numbers"), "the trial numbers");
      return trialNumbersSchema.parse(await res.json());
    },
    staleTime: 60_000,
  });
  const reminders = useQuery({
    queryKey: [...TRIAL_TOOLS_KEY, "reminders"],
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch("/api/trials/reminders"), "the reminders");
      return z.object({ reminders: trialReminderRowsSchema }).parse(await res.json()).reminders;
    },
    staleTime: 60_000,
  });

  return (
    <TrialToolsView
      tracks={part(tracks, t("the trial tracks", "مسار التجارب"))}
      numbers={part(numbers, t("the trial numbers", "أرقام التجارب"))}
      reminders={part(reminders, t("the reminders", "التذكيرات"))}
      overrides={overrides}
      now={now}
      canMarkLeft={can("handle_support")}
      canSwitchReminders={can("manage_trial_reminders")}
    />
  );
}
