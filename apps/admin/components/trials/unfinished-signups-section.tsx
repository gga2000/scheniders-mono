"use client";

import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { SkeletonRows } from "@/components/shared/kit";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { useLiveTick } from "@/hooks/use-live-tick";
import { useStaffTexts } from "@/hooks/use-staff-texts";
import { UNFINISHED_SIGNUPS_KEY, useUnfinishedSignups } from "@/hooks/use-unfinished-signups";
import { useT } from "@/lib/console-lang";
import { failureOf, sendJson } from "@/lib/send-json";
import type { SignupMark, UnfinishedSignup } from "@/lib/unfinished-signups";
import { UnfinishedSignupsView } from "./unfinished-signups-view";

/** Reads the people who left the sign-up, and saves what staff did about each. */
export function UnfinishedSignupsSection() {
  const t = useT();
  const tick = useLiveTick(60_000);
  const now = useMemo(() => new Date(tick), [tick]);
  const { overrides } = useStaffTexts();
  const read = useUnfinishedSignups(true);
  const queryClient = useQueryClient();
  const [takenOff, setTakenOff] = useState<UnfinishedSignup | null>(null);

  const save = useMutation({
    mutationFn: async ({ person, mark }: { person: UnfinishedSignup; mark: SignupMark }) => {
      const answer = await sendJson("/api/trials/unfinished/mark", { id: person.id, mark });
      if (!answer.ok) throw failureOf(answer.status, answer.data, t("Could not save it", "ما انحفظ"));
    },
    onSuccess: (_, { person, mark }) => {
      setTakenOff(mark === "dismissed" ? person : null);
      return queryClient.invalidateQueries({ queryKey: UNFINISHED_SIGNUPS_KEY });
    },
  });

  const what = t("the unfinished sign-ups", "اللي ما كمّلوا التسجيل");
  if (read.isError && !read.data) {
    return <LoadError what={what} shows="list" error={read.error} onRetry={() => read.refetch()} retrying={read.isFetching} />;
  }
  if (!read.data) return <SkeletonRows count={5} row="h-[72px]" />;
  return (
    <>
      <StaleLine read={read} what={what} kept="list" />
      <UnfinishedSignupsView
        people={read.data}
        now={now}
        overrides={overrides}
        busy={save.isPending}
        failure={save.isError ? save.error.message : null}
        takenOff={takenOff}
        onMark={(person, mark) => save.mutate({ person, mark })}
      />
    </>
  );
}
