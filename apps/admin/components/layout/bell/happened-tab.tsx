"use client";

import Link from "next/link";
import { History } from "lucide-react";
import { EmptyState, SkeletonRows } from "@/components/shared/kit";
import { LoadFailedLine } from "@/components/shared/load-failed-line";
import { StaleLine } from "@/components/shared/stale-line";
import type { useRecentSteps } from "@/hooks/use-recent-steps";
import { isNewStep } from "@/hooks/use-bell-read-mark";
import { dayOf } from "@/lib/baghdad-day";
import { useT } from "@/lib/console-lang";
import { BellList } from "./bell-list";
import { StepRow } from "./step-row";
import type { BellWaiting } from "./use-bell-waiting";

const HEADING = "px-4 pb-1 pt-3 text-[13px] font-semibold text-foreground/70";

/**
 * The bell's second tab: what the team did, newest first, and above it what is
 * wrong or on its way that this login cannot act on. Nothing here is counted
 * in the red number.
 */
export function HappenedTab({
  recent,
  readUpTo,
  waiting,
  onLeave,
}: {
  recent: ReturnType<typeof useRecentSteps>;
  readUpTo: string | null;
  waiting: BellWaiting;
  onLeave: () => void;
}) {
  const t = useT();
  const rows = waiting.rows.filter((row) => !row.mine);
  const failures = waiting.failures.filter((failure) => !failure.mine);
  const today = dayOf(new Date().toISOString());
  const steps = recent.data ?? [];
  const groups = [
    { title: t("Today", "اليوم"), steps: steps.filter((step) => dayOf(step.created_at) === today) },
    { title: t("Before today", "قبل اليوم"), steps: steps.filter((step) => dayOf(step.created_at) !== today) },
  ].filter((group) => group.steps.length > 0);
  const what = t("the recent steps", "آخر الخطوات");

  return (
    <>
      {rows.length + failures.length > 0 && (
        <section className="border-b border-[var(--card-border)]" aria-label={t("Not on you", "مو عليك")}>
          <h3 className={HEADING}>{t("Good to know, not on you", "للعلم، مو عليك")}</h3>
          <BellList rows={rows} failures={failures} onLeave={onLeave} />
        </section>
      )}
      <StaleLine read={recent} what={what} kept="list" className="px-4 pt-3" />
      {recent.isError && !recent.data ? (
        <LoadFailedLine
          className="justify-center px-4 py-6"
          what={what}
          error={recent.error}
          onRetry={() => void recent.refetch()}
          retrying={recent.isFetching}
        />
      ) : recent.isPending ? (
        // Pending, not loading: the read may still wait for the page's own reads.
        <div className="p-4">
          <p className="sr-only">{t("Loading...", "دا نحمّل…")}</p>
          <SkeletonRows count={4} row="h-10" />
        </div>
      ) : steps.length === 0 ? (
        <EmptyState icon={History} title={t("No steps yet", "ماكو خطوات بعد")}>
          {t("What the team does in the console lines up here.", "اللي يسويه الفريق بالتطبيق يتصف هنا.")}
        </EmptyState>
      ) : (
        <>
          {groups.map((group) => (
            <section key={group.title} aria-label={group.title}>
              <h3 className={HEADING}>{group.title}</h3>
              {group.steps.map((step) => (
                <StepRow key={step.id} step={step} isNew={isNewStep(step.created_at, readUpTo)} onLeave={onLeave} />
              ))}
            </section>
          ))}
          <Link href="/activity" onClick={onLeave} className="block border-t border-[var(--card-border)] px-4 py-3 text-[13px] font-semibold text-foreground hover:bg-foreground/5">
            {t("Open the activity log", "افتح سجل الشغل")}
          </Link>
        </>
      )}
    </>
  );
}
