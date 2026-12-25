"use client";

import { Suspense, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { MessageSquareText } from "lucide-react";
import { cn } from "@/lib/utils";
import { waitingBadge } from "@/lib/admin-menu";
import { useSupportCase, useSupportCases, useSupportNeedsUs, useSupportTasks } from "@/hooks/use-support-cases";
import { SupportCaseList } from "@/components/support/support-case-list";
import { SupportConversation } from "@/components/support/support-conversation";
import { SupportShopCard } from "@/components/support/support-shop-card";
import { SupportAlertsToggle } from "@/components/support/support-alerts-toggle";
import { SupportScoreboardView } from "@/components/support/support-scoreboard";
import { SupportNeedsUs } from "@/components/support/support-needs-us";
import { SupportToday } from "@/components/support/support-today";
import { SupportNoticeBar } from "@/components/support/support-notice-bar";
import { SupportTabCount } from "@/components/support/support-tab-count";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { PageHead, SkeletonRows } from "@/components/shared/kit";
import { waitingOnUsLine, type ScoreboardDays } from "@/lib/support";
import { ConsoleLangProvider, useConsoleLang, useMerchantsLang, useT } from "@/lib/console-lang";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";

type View = "open" | "solved" | "needs" | "today" | "scoreboard";

const VIEWS: { id: View; label: string; labelAr: string }[] = [
  { id: "open", label: "Open", labelAr: "مفتوحة" },
  { id: "solved", label: "Solved", labelAr: "انحلت" },
  { id: "needs", label: "Needs us", labelAr: "يحتاجونا" },
  { id: "today", label: "Today", labelAr: "اليوم" },
  { id: "scoreboard", label: "Scoreboard", labelAr: "النتائج" },
];

const PANE = "min-h-0 overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)]";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Support in Arabic by default (Ali, 16 Dec 2026), with the Merchants page's
 * switch and the same kept choice. Left to right in both: lang only.
 */
export default function SupportPage() {
  const [lang, setLang] = useMerchantsLang();
  return (
    <ConsoleLangProvider lang={lang}>
      <div lang={lang}>
        <Suspense>
          <SupportInbox langSwitch={<MerchantsLangSwitch lang={lang} onChange={setLang} />} />
        </Suspense>
      </div>
    </ConsoleLangProvider>
  );
}

/** The shape of a conversation while the first read is on its way. */
function ConversationSkeleton() {
  return (
    <div className="flex h-full flex-col justify-end gap-3 p-4" aria-busy="true">
      {["w-1/2", "ml-auto w-2/5", "w-3/5", "ml-auto w-1/2"].map((place) => (
        <div key={place} className={cn("h-14 rounded-2xl bg-foreground/[0.05] motion-safe:animate-pulse", place)} />
      ))}
      <div className="mt-2 h-14 rounded-xl bg-foreground/[0.05] motion-safe:animate-pulse" />
    </div>
  );
}

function SupportInbox({ langSwitch }: { langSwitch: ReactNode }) {
  const t = useT();
  const lang = useConsoleLang();
  // An alert links to /support?case=<id>: open that conversation first.
  // The weekly report links to /support?view=scoreboard.
  const params = useSearchParams();
  const linkedCase = params.get("case");
  // My work links its lists to /support?view=today and ?view=needs.
  const linkedView = VIEWS.find((v) => v.id === params.get("view"))?.id;
  const [view, setView] = useState<View>(linkedView ?? "open");
  const [selectedId, setSelectedId] = useState<string | null>(
    linkedCase && UUID_RE.test(linkedCase) ? linkedCase : null,
  );
  const [boardDays, setBoardDays] = useState<ScoreboardDays>(7);
  // The scoreboard keeps the open inbox loaded for the "waiting on us" line.
  const list = useSupportCases(view === "solved" ? "solved" : "open");
  const cases = list.data?.cases ?? [];
  // Nothing picked yet: open the conversation that has waited longest.
  const inbox = view === "open" || view === "solved";
  const activeId = inbox ? (selectedId ?? cases[0]?.id ?? null) : null;
  const detail = useSupportCase(activeId);
  // A read that never landed shows "?" on its tab, not no count: no count
  // reads as nothing waiting. A failed re-read keeps the last count, as the
  // list under it keeps its rows (round 25 structure new 2).
  const needsUsRead = useSupportNeedsUs();
  const needsUsBadge = waitingBadge(
    { data: needsUsRead.data?.length, isError: needsUsRead.isError && needsUsRead.data === undefined },
    "to look at",
    "the shops that need us",
  );
  const needsUs = {
    ...needsUsBadge,
    label: t(
      needsUsBadge.label,
      needsUsBadge.count === null ? "ما كدرنا نشوف المتاجر اللي تحتاجنا" : `${needsUsBadge.count} لازم تنشاف`,
    ),
  };
  const tasks = useSupportTasks();
  const myCallsBadge = waitingBadge(
    { data: tasks.data?.tasks.filter((task) => task.owner_id === tasks.data?.me).length, isError: tasks.isError && tasks.data === undefined },
    "to call today",
    "today's calls",
  );
  const myCalls = {
    ...myCallsBadge,
    label: t(
      myCallsBadge.label,
      myCallsBadge.count === null ? "ما كدرنا نشوف اتصالات اليوم" : `${myCallsBadge.count} لازم تتصل بيهم اليوم`,
    ),
  };

  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHead
        title={t("Support", "الدعم")}
        note={waitingOnUsLine({ count: list.data?.waitingOnUs, isError: list.isError && list.data === undefined }, lang)}
      >
          <SupportAlertsToggle />
          {langSwitch}
          <div className="inline-flex rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] p-1">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  setView(v.id);
                  setSelectedId(null);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors",
                  view === v.id ? "bg-foreground text-background" : "text-foreground-muted hover:text-foreground",
                )}
              >
                {t(v.label, v.labelAr)}
                {v.id === "needs" && <SupportTabCount badge={needsUs} selected={view === "needs"} tone="bg-amber-500/15 text-[var(--ink-amber)]" />}
                {v.id === "today" && <SupportTabCount badge={myCalls} selected={view === "today"} tone="bg-sky-500/15 text-[var(--ink-blue)]" />}
              </button>
            ))}
          </div>
      </PageHead>

      <SupportNoticeBar />

      {view === "scoreboard" ? (
        <SupportScoreboardView days={boardDays} onDaysChange={setBoardDays} />
      ) : view === "today" ? (
        <SupportToday />
      ) : view === "needs" ? (
        <SupportNeedsUs
          onOpenCase={(caseId) => {
            setView("open");
            setSelectedId(caseId);
          }}
        />
      ) : list.isError && !list.data ? (
        <div className={PANE}>
          <LoadError what={t("the conversations", "المحادثات")} shows="list" onRetry={() => void list.refetch()} retrying={list.isFetching} error={list.error} />
        </div>
      ) : (
        <div className="grid h-[calc(100vh-16.5rem)] min-h-[520px] grid-cols-1 gap-4 lg:grid-cols-[320px_minmax(0,1fr)_300px]">
          <div className={cn(PANE, "overflow-y-auto")}>
            {/* A failed 10 s re-read keeps the list it had and says how old it is. */}
            <StaleLine
              read={list}
              what={t("the conversations", "المحادثات")}
              kept="list"
              className="border-b border-[var(--card-border)] px-4 py-2"
            />
            <SupportCaseList
              cases={cases}
              selectedId={activeId}
              onSelect={setSelectedId}
              isLoading={list.isLoading}
              emptyLabel={view === "open" ? t("Inbox is clear.", "ماكو شي ينتظر.") : t("No solved conversations yet.", "ماكو محادثات انحلت بعد.")}
            />
          </div>

          <div className={PANE}>
            {activeId === null && list.isLoading ? (
              <ConversationSkeleton />
            ) : activeId === null ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-foreground/70">
                <MessageSquareText className="h-10 w-10" />
                <p className="text-sm font-medium">
                  {t(
                    "When a merchant presses Help in their app, the conversation shows up here.",
                    "من يضغط التاجر على المساعدة بتطبيقه، المحادثة تطلع هنا.",
                  )}
                </p>
              </div>
            ) : detail.isError && !detail.data ? (
              <LoadError
                what={t("this conversation", "هاي المحادثة")}
                shows="page"
                onRetry={() => void detail.refetch()}
                retrying={detail.isFetching}
                error={detail.error}
                compact
              />
            ) : detail.data ? (
              // A failed 5 s re-read keeps the conversation drawn, so the reply
              // or note being typed (and its send's id) stays; a line says so.
              <div className="flex h-full flex-col">
                <StaleLine
                  read={detail}
                  what={t("this conversation", "هاي المحادثة")}
                  kept="page"
                  gone={t("This conversation is no longer there.", "هاي المحادثة ما بقت موجودة.")}
                  className="border-b border-[var(--card-border)] px-4 py-2"
                />
                <div className="min-h-0 flex-1">
                  <SupportConversation
                    key={detail.data.case.id}
                    supportCase={detail.data.case}
                    messages={detail.data.messages}
                    notes={detail.data.notes}
                  />
                </div>
              </div>
            ) : (
              <ConversationSkeleton />
            )}
          </div>

          <div className={PANE}>
            {detail.data && activeId !== null ? (
              <SupportShopCard shop={detail.data.shop} caseId={detail.data.case.id} />
            ) : list.isLoading || detail.isLoading ? (
              <SkeletonRows count={6} row="h-9" className="p-4" />
            ) : (
              <div className="flex h-full items-center justify-center p-6 text-center text-sm text-foreground/70">
                {t("The shop's plan, wallet and orders show here.", "باقة المتجر ومحفظته وطلباته تطلع هنا.")}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
