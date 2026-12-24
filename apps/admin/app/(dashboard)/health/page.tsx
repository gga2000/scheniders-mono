"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import {
  AlertTriangle,
  Wallet,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { okOrLoadFailure, pollEvery } from "@/lib/load-failure";
import { EmptyState, PageHead, SkeletonRows, TABLE_HEAD } from "@/components/shared/kit";
import { ShopNameLink } from "@/components/shared/shop-name-link";
import { NumberCell, NumberStrip } from "@/components/shared/number-strip";
import { formatCount, formatIQD } from "@/lib/format";
import { shopFormHref } from "@/lib/shop-actions";
import { shopsAtRiskLine } from "@/lib/merchant-health";
import { useCan } from "@/hooks/use-admin-auth";
import { cn } from "@/lib/utils";
import { adminFetch } from "@/lib/admin-fetch";
import { planLabel } from "@/types/admin";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface PlatformHealth {
  totalTenants: number;
  activeTenants: number;
  trialTenants: number;
  suspendedTenants: number;
  ordersLast24h: number;
}

interface RiskIndicator {
  tenant_id: string;
  business_name: string;
  risk_score: number;
  reasons: string[];
  balance_iqd: number;
  plan: string;
}

interface LowBalanceWallet {
  tenant_id: string;
  business_name: string;
  balance_iqd: number;
  threshold_iqd: number;
}

interface TenantGrowth {
  thisMonth: number;
  lastMonth: number;
}

interface HealthData {
  platformHealth: PlatformHealth;
  riskIndicators: RiskIndicator[];
  lowBalanceWallets: LowBalanceWallet[];
  tenantGrowth: TenantGrowth;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** The points behind each risk (app/api/health/route.ts). */
const RISK_POINTS = "Wallet under its alert amount: 3. Locked: 3. No orders in 30 days: 2. On hold: 2.";

/*
 * Every shop on this list scored 3 or more (app/api/health/route.ts), so none
 * is painted green as if it were safe: up to 6 amber, 7 and up red.
 */
function getRiskBarColor(score: number): string {
  return score <= 6 ? "bg-amber-500" : "bg-red-500";
}

function getRiskBarBg(score: number): string {
  return score <= 6 ? "bg-amber-500/15" : "bg-red-500/15";
}

// ---------------------------------------------------------------------------
// Query
// ---------------------------------------------------------------------------

async function fetchHealth(): Promise<HealthData> {
  const res = okOrLoadFailure(await adminFetch("/api/health"), "the health numbers");
  return res.json();
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function HealthPage() {
  const canTopUp = useCan()("top_up_wallet");
  const pageRead = useQuery<HealthData>({
    queryKey: ["admin", "health"],
    queryFn: fetchHealth,
    staleTime: 30_000,
    refetchInterval: pollEvery(60_000),
  });
  const { data, isLoading, isError, error, refetch, isFetching } = pageRead;

  if (isError && !data) {
    return (
      <div className="p-4 md:p-6 space-y-6">
        <PageHead title="Shops at risk" />
        <LoadError what="the health numbers" error={error} onRetry={() => refetch()} retrying={isFetching} />
      </div>
    );
  }

  const health = data?.platformHealth;
  const riskIndicators = data?.riskIndicators ?? [];
  const lowBalanceWallets = data?.lowBalanceWallets ?? [];
  const growth = data?.tenantGrowth;

  const hasIssues =
    riskIndicators.length > 0 || lowBalanceWallets.length > 0;

  const activePercent =
    health && health.totalTenants > 0
      ? Math.round((health.activeTenants / health.totalTenants) * 100)
      : 0;

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <PageHead title="Shops at risk" />
      <StaleLine read={pageRead} what="the health numbers" />

      {/* Platform Status Bar. While the read runs, a neutral bar of the same
          height holds its place, so the numbers under it do not drop 70 px when
          it lands (round 19). */}
      {isLoading ? (
        <div
          role="status"
          className="rounded-2xl px-4 py-3 flex items-center gap-3 text-sm font-semibold border border-[var(--card-border)] text-foreground/70"
        >
          <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
          Checking shops...
        </div>
      ) : !hasIssues && !health?.totalTenants ? null : (
        <div
          className={`rounded-2xl px-4 py-3 flex items-center gap-3 text-sm font-semibold ${
            hasIssues
              ? "bg-amber-500/5 border border-amber-200 text-[var(--ink-amber)]"
              : "bg-green-500/5 border border-green-200 text-[var(--ink-green)]"
          }`}
        >
          {hasIssues ? (
            <>
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {shopsAtRiskLine(riskIndicators, lowBalanceWallets)}
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              No shop needs a look right now
            </>
          )}
        </div>
      )}

      {/* Headline numbers, each naming its window (board v6: one surface). */}
      <NumberStrip columns={4} label="Shop health numbers">
        <NumberCell
          label="Active shops, now"
          value={health ? formatCount(health.activeTenants) : "..."}
          note={health ? `${activePercent}% of ${formatCount(health.totalTenants)} shops` : "..."}
        />
        <NumberCell label="Orders, last 24 hours" value={health ? formatCount(health.ordersLast24h) : "..."} />
        <NumberCell
          label="Shops at risk, now"
          value={data ? formatCount(riskIndicators.length) : "..."}
          alert={riskIndicators.length > 0}
        />
        <NumberCell
          label="New shops, this month"
          value={growth ? formatCount(growth.thisMonth) : "..."}
          note={growth ? `${formatCount(growth.lastMonth)} last month` : "..."}
        />
      </NumberStrip>

      {/* Risk Alerts */}
      <div className="pastel-card overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--card-border)] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-foreground/70" />
          <h2 className="text-[15px] font-semibold text-foreground">Why they are at risk</h2>
          <p className="ml-auto text-[13px] text-foreground/70" title={RISK_POINTS}>
            Listed from 3 points, red from 7
          </p>
        </div>

        {isLoading ? (
          <SkeletonRows count={4} className="p-4" />
        ) : riskIndicators.length === 0 ? (
          <EmptyState icon={CheckCircle2} title="No shops at risk">
            No shop meets a risk rule: a low wallet, a lock, a hold, or no orders in 30 days.
          </EmptyState>
        ) : (
          <div className="divide-y divide-[var(--card-border)]">
            {riskIndicators.map((ri) => (
              <div
                key={ri.tenant_id}
                className="px-4 py-3 flex flex-col md:flex-row md:items-center gap-3"
              >
                {/* Business info */}
                <div className="md:w-1/4 min-w-0">
                  <ShopNameLink id={ri.tenant_id} name={ri.business_name} displayId={null} />
                  <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-foreground/5 text-foreground/70 mt-1 inline-block">
                    {planLabel(ri.plan)}
                  </span>
                </div>

                {/* Risk score bar */}
                <div className="md:w-1/4 min-w-0">
                  <div className="flex items-center gap-2">
                    <div
                      className={`flex-1 h-2.5 rounded-full ${getRiskBarBg(
                        ri.risk_score
                      )} overflow-hidden`}
                    >
                      <div
                        className={`h-full rounded-full ${getRiskBarColor(
                          ri.risk_score
                        )} transition-all duration-500`}
                        style={{
                          width: `${Math.min(100, (ri.risk_score / 10) * 100)}%`,
                        }}
                      />
                    </div>
                    <span className="text-xs font-bold text-foreground/70 tabular-nums shrink-0" title={RISK_POINTS}>
                      Risk {ri.risk_score} of 10
                    </span>
                  </div>
                </div>

                {/* Reason pills */}
                <div className="md:flex-1 flex flex-wrap gap-1.5">
                  {ri.reasons.map((reason) => (
                    <span
                      key={reason}
                      className="px-2 py-0.5 rounded-full text-xs font-semibold bg-red-500/15 text-[var(--ink-red)]"
                    >
                      {reason}
                    </span>
                  ))}
                </div>

                {/* Balance */}
                <div className="md:w-32 text-right">
                  <p className="text-[13px] text-foreground/70">Wallet</p>
                  <p className="text-sm font-medium text-foreground tabular-nums">
                    {formatIQD(ri.balance_iqd)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Low Balance Wallets */}
      <div className="pastel-card overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--card-border)] flex items-center gap-2">
          <Wallet className="w-4 h-4 text-foreground/70" />
          <h2 className="text-[15px] font-semibold text-foreground">
            Wallets under their alert amount
          </h2>
          {!isLoading && (
            <span className="ml-auto text-xs text-foreground/70">
              {lowBalanceWallets.length} wallet
              {lowBalanceWallets.length !== 1 ? "s" : ""}
            </span>
          )}
        </div>

        {isLoading ? (
          <SkeletonRows count={4} className="p-4" />
        ) : lowBalanceWallets.length === 0 ? (
          <EmptyState icon={CheckCircle2} title="No wallet is under its alert amount" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--card-border)]">
                  <th className={TABLE_HEAD}>
                    Shop
                  </th>
                  <th className={cn(TABLE_HEAD, "text-right")}>
                    Balance
                  </th>
                  <th className={cn(TABLE_HEAD, "text-right")}>
                    Alert amount
                  </th>
                  <th className={cn(TABLE_HEAD, "text-right")}>
                    Short by
                  </th>
                  {/* The shop page's Add money form exists only for a login that may top up. */}
                  {canTopUp && (
                    <th className={TABLE_HEAD}>
                      <span className="sr-only">Add money</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {lowBalanceWallets.map((w) => {
                  const deficit = w.threshold_iqd - w.balance_iqd;
                  return (
                    <tr
                      key={w.tenant_id}
                      className="border-b border-[var(--card-border)] last:border-0 hover:bg-foreground/[0.02] transition-colors"
                    >
                      <td className="px-4 py-3">
                        <ShopNameLink id={w.tenant_id} name={w.business_name} displayId={null} />
                      </td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums">
                        {formatIQD(w.balance_iqd)}
                      </td>
                      <td className="px-4 py-3 text-right text-foreground/70 tabular-nums">
                        {formatIQD(w.threshold_iqd)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-[var(--ink-red)] tabular-nums">
                        {formatIQD(deficit)}
                      </td>
                      {canTopUp && (
                        <td className="px-4 py-3 text-right">
                          <Link
                            href={shopFormHref(w.tenant_id, "money")}
                            className="inline-flex items-center gap-1 whitespace-nowrap px-3 py-1 rounded-xl bg-foreground/5 hover:bg-foreground/10 text-foreground/70 hover:text-foreground text-xs font-semibold transition-all border border-[var(--card-border)]"
                          >
                            <Wallet className="w-3 h-3" />
                            Add money
                          </Link>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
