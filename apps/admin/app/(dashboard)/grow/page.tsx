"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { GrowView, type GrowActions } from "@/components/grow/grow-view";
import { GrowSkeleton } from "@/components/grow/grow-skeleton";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";
import { PageHead } from "@/components/shared/kit";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { adminFetch } from "@/lib/admin-fetch";
import { ConsoleLangProvider, inLang, useMerchantsLang } from "@/lib/console-lang";
import { growBoardSchema, sendAnswerSchema, testAnswerSchema } from "@/lib/grow";
import { okOrLoadFailure } from "@/lib/load-failure";
import { sendStep } from "@/lib/send-json";

const BOARD_KEY = ["admin", "grow-board"] as const;

/**
 * «Grow» (build plan package 6): the paying-shops goal, a message to a group
 * of shops, and where shops come from. Super admins only. Arabic first.
 */
export default function GrowPage() {
  const [lang, setLang] = useMerchantsLang();
  const queryClient = useQueryClient();
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const read = useQuery({
    queryKey: BOARD_KEY,
    queryFn: async () => growBoardSchema.parse(await okOrLoadFailure(await adminFetch("/api/grow"), "the Grow page").json()),
    staleTime: 30_000,
  });
  const refresh = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: BOARD_KEY }),
      queryClient.invalidateQueries({ queryKey: ["admin", "paying-goal"] }),
    ]);
  }, [queryClient]);
  const t = useCallback((en: string, ar: string) => inLang(lang, en, ar), [lang]);

  const actions = useMemo<GrowActions>(
    () => ({
      saveGoal: async (goal) => {
        await sendStep("/api/grow/goal", goal, "PUT");
        await refresh();
        return null;
      },
      test: async (input) => testAnswerSchema.parse(await sendStep("/api/grow/messages", input)),
      send: async (id) => {
        const answer = sendAnswerSchema.parse(await sendStep(`/api/grow/messages/${id}/send`, {}));
        await refresh();
        return answer;
      },
    }),
    [refresh],
  );

  return (
    <ConsoleLangProvider lang={lang}>
      <div className="p-4 md:p-6" lang={lang}>
        {!read.data ? (
          <div className="space-y-5">
            <PageHead
              title={t("Grow", "النمو")}
              note={t("The goal, a word to the shops, and where they come from.", "الهدف، كلمة للمتاجر، ومنين يجون.")}
            >
              <MerchantsLangSwitch lang={lang} onChange={setLang} />
            </PageHead>
            {read.isError && !read.data ? (
              <LoadError what={t("the Grow page", "صفحة النمو")} onRetry={() => void read.refetch()} retrying={read.isFetching} error={read.error} />
            ) : (
              <GrowSkeleton />
            )}
          </div>
        ) : (
          <>
            <StaleLine read={read} what={t("the Grow page", "صفحة النمو")} className="mb-4" />
            <GrowView board={read.data} nowMs={nowMs} actions={actions} langSwitch={<MerchantsLangSwitch lang={lang} onChange={setLang} />} />
          </>
        )}
      </div>
    </ConsoleLangProvider>
  );
}
