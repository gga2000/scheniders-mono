"use client";

import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { useCan } from "@/hooks/use-admin-auth";
import { useCommissionConfigs } from "@/hooks/use-admin-commissions";
import { Users } from "lucide-react";
import type { AdminEmployee, CommissionType } from "@/types/leads";
import { NumberCell, NumberStrip } from "@/components/shared/number-strip";
import { LoadFailedLine } from "@/components/shared/load-failed-line";
import { StaleLine } from "@/components/shared/stale-line";
import { EmptyState, Panel, SkeletonRows, TABLE_HEAD, ToneChip } from "@/components/shared/kit";
import { commissionRuleLines } from "@/lib/commission-rule";
import { formatCount, formatIQD } from "@/lib/format";
import { PersonLink } from "./person-face";
import { StaffPayPanel } from "./staff-pay-panel";

interface TeamCommissionDashboardProps {
  employees: AdminEmployee[];
}

const RULE_KIND: Record<CommissionType, string> = {
  per_order: "Paid per order",
  percentage: "Share of the orders",
  tiered_bonus: "Rate by number of orders",
  custom: "Custom rule",
};

export function TeamCommissionDashboard({ employees }: TeamCommissionDashboardProps) {
  const maySeePay = useCan()("manage_commissions");
  const configsRead = useCommissionConfigs();
  const { data: configs, isLoading: configsLoading } = configsRead;

  const totals = useMemo(() => {
    const earned = employees.reduce((sum, e) => sum + e.commission_earned, 0);
    const waiting = employees.reduce((sum, e) => sum + e.commission_pending, 0);
    // Every commission is earned and "pending" is the part not paid yet
    // (admin_team_counts), so earned minus pending is exactly what was paid.
    return { earned, waiting, paid: earned - waiting };
  }, [employees]);

  const sorted = useMemo(() => [...employees].sort((a, b) => b.commission_earned - a.commission_earned), [employees]);

  return (
    <div className="space-y-5">
      {maySeePay && <StaffPayPanel employees={employees} />}

      <NumberStrip columns={3} label="Commissions, all time">
        <NumberCell label="Earned, all time" value={formatIQD(totals.earned)} />
        <NumberCell label="Waiting to be paid" value={formatIQD(totals.waiting)} />
        <NumberCell label="Paid, all time" value={formatIQD(totals.paid)} />
      </NumberStrip>

      <Panel title="Commission rules">
        {/* A failed refresh keeps the settings shown, under this line. */}
        <StaleLine read={configsRead} what="the commission settings" kept="settings" className="mb-3" />
        {configsLoading ? (
          <SkeletonRows count={1} row="h-20" />
        ) : !configs ? (
          <LoadFailedLine
            className="py-4"
            what="the commission settings"
            error={configsRead.error}
            onRetry={() => void configsRead.refetch()}
            retrying={configsRead.isFetching}
          />
        ) : configs.length === 0 ? (
          <p className="text-sm text-foreground/70 py-4">No commission rules set up yet.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {configs.map((config) => {
              const lines = commissionRuleLines(config);
              return (
                <div
                  key={config.id}
                  className={cn("rounded-xl border border-[var(--card-border)] p-4", !config.is_active && "bg-foreground/[0.03]")}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="name-dir truncate text-sm font-semibold text-foreground" title={config.name}>
                        {config.name}
                      </h3>
                      <p className="text-xs text-foreground/70">{RULE_KIND[config.type]}</p>
                    </div>
                    <ToneChip tone={config.is_active ? "green" : "grey"}>{config.is_active ? "In use" : "Off"}</ToneChip>
                  </div>
                  <div className="mt-2 text-sm tabular-nums text-foreground">
                    {lines ? lines.map((line) => <p key={line}>{line}</p>) : <p className="text-foreground/70">Its amount is not written here.</p>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      <section aria-label="Commission by person" className="pastel-card overflow-hidden">
        <div className="flex flex-wrap items-baseline gap-x-3 px-5 pb-3 pt-5">
          <h2 className="text-[15px] font-semibold text-foreground">Commission by person</h2>
          <p className="text-[13px] text-foreground/70">All time</p>
        </div>

        {sorted.length === 0 ? (
          <EmptyState icon={Users} title="No team members yet">
            People you add with Add employee show here with what they earned.
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--card-border)]">
                  <th className={cn(TABLE_HEAD, "pl-5")}>Person</th>
                  <th className={cn(TABLE_HEAD, "text-right")}>Stores built</th>
                  <th className={cn(TABLE_HEAD, "text-right")}>Converted</th>
                  <th className={cn(TABLE_HEAD, "text-right")}>Earned, IQD</th>
                  <th className={cn(TABLE_HEAD, "text-right")}>Waiting, IQD</th>
                  <th className={cn(TABLE_HEAD, "text-right")}>Paid, IQD</th>
                  <th className={cn(TABLE_HEAD, "pr-5")}>Pay</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((emp) => (
                  <tr key={emp.id} className="border-b border-[var(--card-border)] last:border-0 hover:bg-foreground/[0.02] transition-colors">
                    <td className="max-w-[260px] py-3 pl-5 pr-4">
                      <PersonLink person={emp} />
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-foreground/80">{formatCount(emp.stores_built)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-foreground/80">{formatCount(emp.leads_converted)}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-foreground">{formatCount(emp.commission_earned)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-foreground/80">{formatCount(emp.commission_pending)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-foreground/80">{formatCount(emp.commission_earned - emp.commission_pending)}</td>
                    <td className="py-3 pl-4 pr-5">
                      <PayChip earned={emp.commission_earned} waiting={emp.commission_pending} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

/** Whether this person is owed money. */
function PayChip({ earned, waiting }: { earned: number; waiting: number }) {
  if (waiting > 0) return <ToneChip tone="amber">To pay</ToneChip>;
  return <ToneChip tone="grey">{earned > 0 ? "All paid" : "Nothing yet"}</ToneChip>;
}
