"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  useAdminEmployeeDetail,
  useEmployeeActions,
} from "@/hooks/use-admin-employee-detail";
import { AchievementCard } from "@/components/team/achievement-card";
import { Pager } from "@/components/team/pager";
import { TeamTabs } from "@/components/team/team-tabs";
import { TeamActionFeed } from "@/components/team/team-action-feed";
import { TeamPerformanceChart } from "@/components/team/team-performance-chart";
import { cn } from "@/lib/utils";
import { ArrowLeft, Coins } from "lucide-react";
import {
  ACHIEVEMENTS,
  type CommissionStatus,
  type EmployeeCommission,
} from "@/types/leads";
import { formatCount, formatDateKey, formatIQD } from "@/lib/format";
import { dayOf } from "@/lib/baghdad-day";
import { NumberCell, NumberStrip } from "@/components/shared/number-strip";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { EmptyState, SkeletonRows, TABLE_HEAD, ToneChip, type Tone } from "@/components/shared/kit";
import { roleLabel } from "@/lib/admin-access";

const tabs = ["Steps", "Commissions", "Achievements", "Performance"] as const;
type Tab = (typeof tabs)[number];

/** "24 Nov", with the year only when it is not this one. */
function periodDay(at: string): string {
  const day = dayOf(at);
  return formatDateKey(day, day.slice(0, 4) !== dayOf(Date.now()).slice(0, 4));
}

/** A commission is worked out first, agreed second, paid last. */
const COMMISSION_STATUS: Record<CommissionStatus, { word: string; tone: Tone }> = {
  pending: { word: "Waiting", tone: "amber" },
  approved: { word: "Approved", tone: "blue" },
  paid: { word: "Paid", tone: "green" },
};

export default function TeamMemberDetailPage() {
  const { id } = useParams<{ id: string }>();
  const detail = useAdminEmployeeDetail(id);
  const { data, isLoading, error, refetch, isFetching } = detail;
  const [activeTab, setActiveTab] = useState<Tab>("Steps");
  const [actionPage, setActionPage] = useState(1);
  const actionsQuery = useEmployeeActions(id, actionPage);
  const actionsData = actionsQuery.data;
  const topRef = useRef<HTMLDivElement>(null);
  const turnPage = (page: number) => {
    setActionPage(page);
    topRef.current?.scrollIntoView({ block: "start" });
  };
  // Only steps never read show the error; a failed refresh keeps them under a stale line.
  const actionsNeverRead = actionsQuery.isError && !actionsData;

  // A read that never landed says so (a missing person gets "Could not
  // find"); it never draws a page of zeros or "not found" for someone who
  // exists. A failed refresh keeps the page under its stale line.
  if (!data) {
    return (
      <div className="p-4 md:p-6 space-y-4">
        <Link
          href="/team"
          className="inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Team
        </Link>
        {isLoading ? (
          <SkeletonRows count={5} row="h-24" />
        ) : (
          <LoadError what="this team member" shows="page" error={error} onRetry={() => refetch()} retrying={isFetching} />
        )}
      </div>
    );
  }

  const { employee, recent_actions, commissions, achievements } = data;
  const initial = (employee.display_name ?? employee.email).charAt(0).toUpperCase();

  const totalPages = actionsData ? Math.ceil(actionsData.total / 50) : 1;
  // Until page 1 loads, the newest of the chart's steps stand in for it.
  const paginatedActions = actionsData?.actions ?? recent_actions.slice(0, 50);

  return (
    <div className="p-4 md:p-6 space-y-5">
      {/* Back link */}
      <Link
        href="/team"
        className="inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Team
      </Link>

      <StaleLine read={detail} what="this team member" kept="page" gone="This team member was removed." />

      {/* Header Card */}
      <div className="pastel-card p-5 md:p-6">
        <div className="flex items-center gap-4">
          {employee.avatar_url ? (
            <ThumbImg
              size={56}
              src={employee.avatar_url}
              alt={employee.display_name ?? ""}
              className="w-14 h-14 rounded-2xl object-cover shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-2xl bg-foreground/10 flex items-center justify-center text-foreground font-bold text-xl shrink-0">
              {initial}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold text-foreground name-dir truncate" title={employee.display_name ?? "Unnamed"}>
              {employee.display_name ?? "Unnamed"}
            </h1>
            <p className="text-sm text-foreground/70 truncate" title={employee.email}>{employee.email}</p>
          </div>
          <span className="px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 bg-gray-500/15 text-[var(--muted)]">
            {roleLabel(employee.role)}
          </span>
        </div>
      </div>

      {/* Quick Stats */}
      <NumberStrip columns={4}>
        <NumberCell label="Leads added" value={formatCount(employee.leads_added)} />
        <NumberCell label="Leads converted" value={formatCount(employee.leads_converted)} />
        <NumberCell label="Stores built" value={formatCount(employee.stores_built)} />
        <NumberCell label="Commission earned" value={formatIQD(employee.commission_earned)} />
      </NumberStrip>

      <TeamTabs tabs={tabs} active={activeTab} onPick={setActiveTab} />

      {/* Tab Content */}
      {activeTab === "Steps" && actionsNeverRead && (
        <section className="pastel-card">
          <LoadError
            compact
            what="these steps" shows="list"
            error={actionsQuery.error}
            onRetry={() => actionsQuery.refetch()}
            retrying={actionsQuery.isFetching}
          />
        </section>
      )}

      {activeTab === "Steps" && !actionsNeverRead && (
        <div ref={topRef} className="scroll-mt-4 space-y-4">
          <StaleLine read={actionsQuery} what="these steps" kept="list" />
          <TeamActionFeed actions={paginatedActions} />
          <Pager page={actionPage} pages={totalPages} onPage={turnPage} />
        </div>
      )}

      {activeTab === "Commissions" && (
        <div className="pastel-card overflow-hidden">
          {commissions.length === 0 ? (
            <EmptyState icon={Coins} title="No commission yet">
              A lead this person turns into a paying shop shows here.
            </EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--card-border)]">
                    <th className={cn(TABLE_HEAD, "pl-5")}>Period</th>
                    <th className={TABLE_HEAD}>Shop</th>
                    <th className={cn(TABLE_HEAD, "text-right")}>Orders</th>
                    <th className={cn(TABLE_HEAD, "text-right")}>{"Orders' money, IQD"}</th>
                    <th className={cn(TABLE_HEAD, "text-right")}>Earned, IQD</th>
                    <th className={cn(TABLE_HEAD, "pr-5")}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {commissions.map((c: EmployeeCommission) => {
                    const shop = c.tenant?.business_name ?? c.lead?.merchant_name ?? "Deleted shop";
                    const status = COMMISSION_STATUS[c.status];
                    return (
                      <tr key={c.id} className="border-b border-[var(--card-border)] last:border-0 hover:bg-foreground/[0.02] transition-colors">
                        <td className="whitespace-nowrap py-3 pl-5 pr-4 text-foreground/80">
                          {periodDay(c.period_start)} to {periodDay(c.period_end)}
                        </td>
                        <td className="name-dir max-w-[260px] truncate px-4 py-3 font-medium text-foreground" title={shop}>
                          {shop}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-foreground/80">{formatCount(c.orders_count)}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-foreground/80">{formatCount(c.order_revenue)}</td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-foreground">{formatCount(c.amount_earned)}</td>
                        <td className="py-3 pl-4 pr-5">
                          <ToneChip tone={status.tone}>{status.word}</ToneChip>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === "Achievements" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {ACHIEVEMENTS.map((ach) => (
            <AchievementCard key={ach.key} achievement={ach} unlocked={achievements.includes(ach.key)} />
          ))}
        </div>
      )}

      {activeTab === "Performance" && (
        <TeamPerformanceChart employeeId={id} actions={recent_actions} />
      )}
    </div>
  );
}
