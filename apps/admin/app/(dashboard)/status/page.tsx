"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";
import { useHourlyJobs } from "@/components/shared/hourly-jobs-alert";
import { StatusSkeleton } from "@/components/status/status-skeleton";
import { StatusView } from "@/components/status/status-view";
import { useAdminAuth, useCan } from "@/hooks/use-admin-auth";
import { adminFetch } from "@/lib/admin-fetch";
import { menuPages, pageTitle } from "@/lib/admin-menu";
import { dayOf } from "@/lib/baghdad-day";
import { ConsoleLangProvider, useMerchantsLang } from "@/lib/console-lang";
import { okOrLoadFailure, pollEvery } from "@/lib/load-failure";
import { pageOpensAnswerSchema, summarisePageOpens } from "@/lib/page-open-summary";
import { sendStep } from "@/lib/send-json";
import type { Part } from "@/lib/system-status";
import { statusAnswerSchema } from "@/lib/system-status-board";

const STATUS_KEY = ["admin", "system-status"] as const;
const testAnswerSchema = z.object({ sent: z.boolean() });

/**
 * «System status» (build plan package 1): read every minute, the clock on
 * the page ticks every 30 seconds so "4 min ago" stays true between reads.
 * Arabic first (q9), with the same عربي / EN choice as Merchants.
 */
/** The pages of one shop, one lead and one person, which carry their list's title in the menu. */
const ONE_PAGE: Readonly<Record<string, string>> = {
  "/merchants/[id]": "One shop's page",
  "/merchants/[id]/import": "Import into one shop",
  "/leads/[id]": "One lead's page",
  "/team/[id]": "One person's page",
};

export default function StatusPage() {
  const [lang, setLang] = useMerchantsLang();
  const can = useCan();
  const { role } = useAdminAuth();
  const superAdmin = role !== null && can("update_settings");
  const queryClient = useQueryClient();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [testResult, setTestResult] = useState<boolean | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const read = useQuery({
    queryKey: STATUS_KEY,
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch("/api/system-status"), "the system status");
      return statusAnswerSchema.parse(await res.json());
    },
    staleTime: 30_000,
    refetchInterval: pollEvery(60_000),
  });

  // The bell reads these already; here they name the stopped jobs on their row.
  const jobs = useHourlyJobs();

  const opens = useQuery({
    queryKey: ["admin", "page-opens", 14],
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch("/api/page-opens?days=14"), "the page opens");
      return pageOpensAnswerSchema.parse(await res.json());
    },
    staleTime: 5 * 60_000,
    enabled: superAdmin,
  });

  const switchPart = useMutation({
    mutationFn: async ({ part, off, note }: { part: Part; off: boolean; note: string }) => {
      await sendStep("/api/system-status/parts", { part, off, note }, "PUT");
    },
    onSuccess: (_, { off }) => {
      toast.success(
        off
          ? lang === "ar"
            ? "ما نراقبه بعد. ما يدز تنبيه."
            : "Not watched now. It sends no alerts."
          : lang === "ar"
            ? "رجع تحت المراقبة."
            : "Watched again.",
      );
      void queryClient.invalidateQueries({ queryKey: STATUS_KEY });
    },
    onError: () => toast.error(lang === "ar" ? "ما كدرنا نغيره. جرب مرة ثانية." : "Could not switch it. Try again."),
  });

  const testAlert = useMutation({
    mutationFn: async () => {
      return testAnswerSchema.parse(await sendStep("/api/system-status/test-alert", {})).sent;
    },
    onMutate: () => setTestResult(null),
    onSuccess: (sent) => setTestResult(sent),
    onError: () => toast.error(lang === "ar" ? "ما انرسل التنبيه. جرب مرة ثانية." : "The test alert did not go. Try again."),
  });

  const pageOpens = useMemo(() => {
    if (!opens.data) return null;
    const menu = menuPages("super_admin").map(({ href, label }) => ({ href, label }));
    // A page of one shop or one lead counts apart from its list.
    const labelOf = (page: string) => {
      return ONE_PAGE[page] ?? pageTitle(page);
    };
    return summarisePageOpens(opens.data, menu, dayOf(nowMs), labelOf);
  }, [opens.data, nowMs]);

  const langSwitch = <MerchantsLangSwitch lang={lang} onChange={setLang} />;

  return (
    <ConsoleLangProvider lang={lang}>
      <div className="p-4 md:p-6" lang={lang}>
        {read.isError && !read.data ? (
          <LoadError what={lang === "ar" ? "حالة النظام" : "the system status"} onRetry={() => void read.refetch()} retrying={read.isFetching} error={read.error} />
        ) : !read.data ? (
          <StatusSkeleton />
        ) : (
          <>
            <StaleLine read={read} what={lang === "ar" ? "حالة النظام" : "the system status"} className="mb-4" />
            <StatusView
              answer={read.data}
              nowMs={nowMs}
              jobs={jobs.data?.jobs}
              langSwitch={langSwitch}
              admin={
                superAdmin
                  ? {
                      switchPart: {
                        onSwitch: (part, off, note) => switchPart.mutate({ part, off, note }),
                        switching: switchPart.isPending,
                      },
                      testAlert: { onSend: () => testAlert.mutate(), sending: testAlert.isPending, result: testResult },
                      pageOpens: { summary: pageOpens, failed: opens.isError },
                    }
                  : undefined
              }
            />
          </>
        )}
      </div>
    </ConsoleLangProvider>
  );
}
