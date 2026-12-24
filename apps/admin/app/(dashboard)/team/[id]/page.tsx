"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  useAdminEmployeeDetail,
  useEmployeeActions,
} from "@/hooks/use-admin-employee-detail";
import { TeamActionFeed } from "@/components/team/team-action-feed";
import { TeamPerformanceChart } from "@/components/team/team-performance-chart";
import { cn } from "@/lib/utils";
import {
  ArrowLeft,
  Loader2,
  Lock,
  CheckCircle2,
} from "lucide-react";
import {
  ACHIEVEMENTS,
  type CommissionStatus,
  type EmployeeCommission,
} from "@/types/leads";
import { formatDay } from "@/lib/format";
import { NumberCell, NumberStrip } from "@/components/shared/number-strip";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { roleLabel } from "@/lib/admin-access";

const tabs = ["Actions", "Commissions", "Achievements", "Performance"] as const;
type Tab = (typeof tabs)[number];

const fmt = (n: number) => new Intl.NumberFormat("en-IQ").format(n);

const commissionStatusStyles: Record<CommissionStatus, string> = {
  pending: "bg-amber-500/15 text-[var(--ink-amber)]",
  approved: "bg-blue-500/15 text-[var(--ink-blue)]",
  paid: "bg-green-500/15 text-[var(--ink-green)]",
};

export default function TeamMemberDetailPage() {
  const { id } = useParams<{ id: string }>();
  const detail = useAdminEmployeeDetail(id);
  const { data, isLoading, error, refetch, isFetching } = detail;
  const [activeTab, setActiveTab] = useState<Tab>("Actions");
  const [actionPage, setActionPage] = useState(1);
  const actionsQuery = useEmployeeActions(id, actionPage);
  const actionsData = actionsQuery.data;
  // Only steps never read show the error; a failed refresh keeps them under a stale line.
  const actionsNeverRead = actionsQuery.isError && !actionsData;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-32">
        <Loader2 className="w-8 h-8 animate-spin text-foreground/70" />
      </div>
    );
  }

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
        <LoadError what="this team member" shows="page" error={error} onRetry={() => refetch()} retrying={isFetching} />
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
            <h1 className="text-xl font-bold text-foreground truncate" title={employee.display_name ?? "Unnamed"}>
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
        <NumberCell label="Leads added" value={fmt(employee.leads_added)} />
        <NumberCell label="Leads converted" value={fmt(employee.leads_converted)} />
        <NumberCell label="Stores built" value={fmt(employee.stores_built)} />
        <NumberCell label="Commission earned" value={`${fmt(employee.commission_earned)} IQD`} />
      </NumberStrip>

      {/* Tab Navigation */}
      <div className="flex gap-1 border-b border-[var(--card-border)]">
        {tabs.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={cn(
              "px-4 py-2.5 text-sm font-semibold transition-colors",
              activeTab === tab
                ? "text-foreground border-b-2 border-foreground"
                : "text-foreground/70 hover:text-foreground"
            )}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === "Actions" && actionsNeverRead && (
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

      {activeTab === "Actions" && !actionsNeverRead && (
        <div className="space-y-4">
          <StaleLine read={actionsQuery} what="these steps" kept="list" />
          <TeamActionFeed actions={paginatedActions} />
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2">
              <button
                onClick={() => setActionPage((p) => Math.max(1, p - 1))}
                disabled={actionPage === 1}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--card-border)] text-foreground/70 hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed transition-all"
              >
                Previous
              </button>
              <span className="text-xs text-foreground/70">
                Page {actionPage} of {totalPages}
              </span>
              <button
                onClick={() => setActionPage((p) => Math.min(totalPages, p + 1))}
                disabled={actionPage === totalPages}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--card-border)] text-foreground/70 hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed transition-all"
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}

      {activeTab === "Commissions" && (
        <div className="pastel-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--card-border)]">
                  <th className="text-left px-4 py-3 text-xs font-semibold text-foreground/70">
                    Period
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-foreground/70">
                    Merchant
                  </th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-foreground/70">
                    Orders
                  </th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-foreground/70">
                    Revenue
                  </th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-foreground/70">
                    Earned
                  </th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-foreground/70">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {commissions.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-12 text-center text-foreground/70 text-sm"
                    >
                      No commission records yet
                    </td>
                  </tr>
                ) : (
                  commissions.map((c: EmployeeCommission) => (
                    <tr
                      key={c.id}
                      className="border-b border-[var(--card-border)] last:border-0 hover:bg-foreground/[0.02] transition-colors"
                    >
                      <td className="px-4 py-3 text-foreground/70 whitespace-nowrap">
                        {formatDay(c.period_start)} to {formatDay(c.period_end)}
                      </td>
                      <td className="px-4 py-3 font-medium text-foreground">
                        {c.tenant?.business_name ??
                          c.lead?.merchant_name ??
                          "---"}
                      </td>
                      <td className="px-4 py-3 text-right text-foreground/70">
                        {fmt(c.orders_count)}
                      </td>
                      <td className="px-4 py-3 text-right text-foreground/70">
                        {fmt(c.order_revenue)} IQD
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-foreground">
                        {fmt(c.amount_earned)} IQD
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={cn(
                            "px-2 py-0.5 rounded-full text-xs font-semibold capitalize",
                            commissionStatusStyles[c.status]
                          )}
                        >
                          {c.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "Achievements" && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {ACHIEVEMENTS.map((ach) => {
            const unlocked = achievements.includes(ach.key);
            return (
              <div
                key={ach.key}
                className={cn(
                  "pastel-card p-4 text-center transition-all",
                  unlocked
                    ? "ring-1"
                    : "opacity-40 grayscale"
                )}
                style={
                  unlocked
                    ? {
                        outlineColor: ach.color,
                        boxShadow: `0 0 12px ${ach.color}25`,
                      }
                    : undefined
                }
              >
                <div
                  className="w-10 h-10 rounded-xl mx-auto flex items-center justify-center mb-2"
                  style={{
                    backgroundColor: unlocked
                      ? `${ach.color}20`
                      : "var(--card-bg)",
                  }}
                >
                  {unlocked ? (
                    <CheckCircle2
                      className="w-5 h-5"
                      style={{ color: ach.color }}
                    />
                  ) : (
                    <Lock className="w-5 h-5 text-foreground/70" />
                  )}
                </div>
                <p className="text-xs font-bold text-foreground">{ach.name}</p>
                <p className="text-xs text-foreground/70 mt-0.5">
                  {ach.description}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {activeTab === "Performance" && (
        <TeamPerformanceChart employeeId={id} actions={recent_actions} />
      )}
    </div>
  );
}
