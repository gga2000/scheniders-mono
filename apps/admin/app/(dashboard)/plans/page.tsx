"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";
import { PlansSkeleton } from "@/components/plans/plans-skeleton";
import { PlansView, type PlanActions } from "@/components/plans/plans-view";
import { PageHead } from "@/components/shared/kit";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { adminFetch } from "@/lib/admin-fetch";
import { ConsoleLangProvider, inLang, useMerchantsLang } from "@/lib/console-lang";
import { okOrLoadFailure } from "@/lib/load-failure";
import {
  applyAnswerSchema,
  planBoardSchema,
  refusalWords,
  shopSearchAnswerSchema,
  tryAnswerSchema,
  type PendingChange,
} from "@/lib/plan-control";
import { sendStep } from "@/lib/send-json";

const BOARD_KEY = ["admin", "plans-board"] as const;

/**
 * «Plans and prices» (build plan package 6): super admins only, read once
 * and again after each save. Arabic first (q9), with the same عربي / EN
 * choice as Merchants.
 */
export default function PlansPage() {
  const [lang, setLang] = useMerchantsLang();
  const queryClient = useQueryClient();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [ending, setEnding] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const read = useQuery({
    queryKey: BOARD_KEY,
    queryFn: async () => planBoardSchema.parse(await okOrLoadFailure(await adminFetch("/api/plans"), "the plans").json()),
    staleTime: 30_000,
  });
  const version = read.data?.version ?? 0;
  const refresh = useCallback(() => queryClient.invalidateQueries({ queryKey: BOARD_KEY }), [queryClient]);
  const t = useCallback((en: string, ar: string) => inLang(lang, en, ar), [lang]);

  const send = useCallback(
    async (changes: PendingChange[], reason: string, apply: boolean) =>
      applyAnswerSchema.parse(await sendStep("/api/plans", { changes, reason, version, apply })),
    [version],
  );

  const actions = useMemo<PlanActions>(
    () => ({
      dryRun: (changes) => send(changes, "", false),
      save: async (changes, reason) => {
        const answer = await send(changes, reason, true);
        if (answer.success || answer.error === "stale") await refresh();
        return answer;
      },
      undoCheck: async (id) => applyAnswerSchema.parse(await sendStep("/api/plans/undo", { id, apply: false })),
      undo: async (id) => {
        const answer = applyAnswerSchema.parse(await sendStep("/api/plans/undo", { id, apply: true }));
        if (answer.success) await refresh();
        return answer;
      },
      refusal: (answer) => (answer.success ? null : refusalWords(answer.error, t)),
      tries: {
        searchShops: async (q) =>
          shopSearchAnswerSchema.parse(await okOrLoadFailure(await adminFetch(`/api/plans/shops?q=${encodeURIComponent(q)}`), "the shops").json()).shops,
        start: async (input) => {
          const answer = tryAnswerSchema.parse(await sendStep("/api/plans/tries", input));
          if (answer.success) {
            await refresh();
            return null;
          }
          return refusalWords(answer.error, t);
        },
        end: (id) => {
          setEnding(id);
          return sendStep("/api/plans/tries", { id }, "DELETE")
            .then(refresh)
            .finally(() => setEnding(null));
        },
        ending,
      },
    }),
    [send, refresh, t, ending],
  );

  const langSwitch = <MerchantsLangSwitch lang={lang} onChange={setLang} />;

  return (
    <ConsoleLangProvider lang={lang}>
      <div className="p-4 md:p-6" lang={lang}>
        {!read.data ? (
          <div className="space-y-5">
            <PageHead
              title={t("Plans and prices", "الباقات والأسعار")}
              note={t("What each plan costs and holds. A new price reaches each shop at its next renewal.", "شكد تكلف كل باقة وشنو بيها. السعر الجديد يوصل كل متجر بتجديده الجاي.")}
            >
              <MerchantsLangSwitch lang={lang} onChange={setLang} />
            </PageHead>
            {read.isError && !read.data ? (
              <LoadError what={t("the plans", "الباقات")} onRetry={() => void read.refetch()} retrying={read.isFetching} error={read.error} />
            ) : (
              <PlansSkeleton />
            )}
          </div>
        ) : (
          <>
            <StaleLine read={read} what={t("the plans", "الباقات")} className="mb-4" />
            <PlansView board={read.data} nowMs={nowMs} actions={actions} langSwitch={langSwitch} />
          </>
        )}
      </div>
    </ConsoleLangProvider>
  );
}
