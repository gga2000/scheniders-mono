"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, FileText } from "lucide-react";
import { LoadError } from "@/components/shared/load-error";
import { EmptyState, PageHead, SkeletonRows, TABLE_HEAD, TONE } from "@/components/shared/kit";
import { StaleLine } from "@/components/shared/stale-line";
import { okOrLoadFailure } from "@/lib/load-failure";
import { formatCount, formatDayTime, formatWhen } from "@/lib/format";
import { staffActionText, staffLogSummary } from "@/lib/staff-actions";
import { ACTIVITY_KINDS, isActivityKind, stepTone, type ActivityKind } from "@/lib/activity-kinds";
import { adminFetch } from "@/lib/admin-fetch";
import { cn } from "@/lib/utils";
import { Pager } from "@/components/team/pager";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

interface ActivityLog {
  id: string;
  action: string;
  details: Record<string, unknown> | null;
  tenant_id: string | null;
  admin_user_id: string | null;
  admin_label: string | null;
  actor_email: string | null;
  /** Who took the step, named as the Merchants badge and the shop's timeline name it (logActor). */
  actor: string;
  created_at: string;
  business_name: string | null;
}

interface ActivityResponse {
  logs: ActivityLog[];
  total: number;
  page: number;
  limit: number;
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function ActivityLogPage() {
  const [page, setPage] = useState(1);
  const [kindFilter, setKindFilter] = useState<ActivityKind | null>(null);
  const limit = 50;

  const params = new URLSearchParams();
  params.set("page", String(page));
  params.set("limit", String(limit));
  if (kindFilter) params.set("kind", kindFilter);

  const pageRead = useQuery<ActivityResponse>({
    queryKey: ["admin", "activity", page, kindFilter],
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch(`/api/activity?${params.toString()}`), "the activity log");
      return res.json();
    },
    staleTime: 30_000,
  });
  const { data, isLoading, error, refetch, isFetching } = pageRead;

  const logs = data?.logs ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.ceil(total / limit);

  const topRef = useRef<HTMLDivElement>(null);
  const turnPage = (next: number) => {
    setPage(next);
    topRef.current?.scrollIntoView({ block: "start" });
  };

  return (
    <div ref={topRef} className="p-4 md:p-6 space-y-4">
      <PageHead title="Activity log" note={data ? `${formatCount(total)} step${total === 1 ? "" : "s"}, newest first` : "What staff did in the console"}>
        <div className="relative inline-flex items-center">
          <select
            aria-label="Kind of step"
            value={kindFilter ?? ""}
            onChange={(e) => {
              setKindFilter(isActivityKind(e.target.value) ? e.target.value : null);
              setPage(1);
            }}
            className={cn(
              "cursor-pointer appearance-none rounded-xl border bg-[var(--card-bg)] py-2 pl-3 pr-9 text-sm font-semibold text-foreground transition-colors",
              kindFilter ? "border-foreground" : "border-[var(--card-border)] hover:border-foreground/30",
            )}
          >
            <option value="">All steps</option>
            {ACTIVITY_KINDS.map((kind) => (
              <option key={kind.value} value={kind.value}>
                {kind.label}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-foreground/70" aria-hidden="true" />
        </div>
      </PageHead>
      <StaleLine read={pageRead} what="the activity log" kept="list" />

      {isLoading ? (
        <SkeletonRows count={10} row="h-11" />
      ) : !data ? (
        <LoadError what="the activity log" shows="list" error={error} onRetry={() => refetch()} retrying={isFetching} />
      ) : logs.length === 0 ? (
        <section className="pastel-card">
          {kindFilter ? (
            <EmptyState icon={FileText} title="No steps of this kind">
              Choose All steps to see everything.
            </EmptyState>
          ) : (
            <EmptyState icon={FileText} title="No steps yet">
              What staff do in the console shows here.
            </EmptyState>
          )}
        </section>
      ) : (
        <div className="pastel-card overflow-x-auto">
          <table className="w-full table-fixed text-sm max-lg:min-w-[900px]">
            <thead>
              <tr className="border-b border-[var(--card-border)]">
                <th className={cn(TABLE_HEAD, "w-[130px] pl-5")}>Time</th>
                <th className={cn(TABLE_HEAD, "w-[27%]")}>Step</th>
                <th className={TABLE_HEAD}>Details</th>
                <th className={cn(TABLE_HEAD, "w-[18%]")}>Shop</th>
                <th className={cn(TABLE_HEAD, "w-[11%] pr-5")}>Who</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => {
                const summary = staffLogSummary(log.action, log.details);
                return (
                  <tr key={log.id} className="border-b border-[var(--card-border)] align-baseline last:border-0 hover:bg-foreground/[0.02] transition-colors">
                    <td className="whitespace-nowrap py-3 pl-5 pr-4 text-foreground/70" title={formatDayTime(log.created_at)}>
                      {formatWhen(log.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-baseline gap-2.5">
                        <span className={cn("h-2 w-2 shrink-0 -translate-y-px rounded-full", TONE[stepTone(log.action, log.details)].solid)} aria-hidden="true" />
                        <span className="name-dir min-w-0 font-semibold text-foreground">{staffActionText(log.action, log.details)}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-foreground/80">
                      {summary && (
                        <span className="name-dir line-clamp-2" title={summary}>
                          {summary}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <LogShop log={log} />
                    </td>
                    <td className="name-dir truncate py-3 pl-4 pr-5 text-foreground/80" title={log.actor}>
                      {log.actor}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Pager page={page} pages={totalPages} onPage={turnPage} />
    </div>
  );
}

/** The shop a step was about, as a link to its page. A deleted shop has none. */
function LogShop({ log }: { log: ActivityLog }) {
  if (!log.tenant_id) return null;
  if (!log.business_name) return <span className="text-foreground/70">Deleted shop</span>;
  return (
    <Link href={`/merchants/${log.tenant_id}`} title={log.business_name} className="name-dir block truncate text-foreground underline-offset-2 hover:underline">
      {log.business_name}
    </Link>
  );
}
