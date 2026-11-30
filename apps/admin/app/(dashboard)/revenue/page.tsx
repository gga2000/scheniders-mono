"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Loader2,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
} from "recharts";
import { LoadError } from "@/components/shared/load-error";
import { PartReadLine, StaleLine } from "@/components/shared/stale-line";
import { formatCount, formatIQD, formatMonth } from "@/lib/format";
import { NumberCell, NumberStrip } from "@/components/shared/number-strip";
import { adminFetch } from "@/lib/admin-fetch";
import { planLabel } from "@/types/admin";
import { pollEvery } from "@/lib/load-failure";
import type { GivenAway } from "@/lib/given-away";

interface RevenueData {
  mrrWaterfall: Array<{ month: string; revenue: number }>;
  /** Wallet charges of the same six months that are not fees (corrections, test reversals). */
  otherCharges: number;
  /** A month the cohort has not reached yet is null. */
  cohorts: Array<{ cohort: string; tenantCount: number; months: Array<number | null> }>;
  ltvDistribution: Array<{ label: string; count: number }>;
  topLTV: Array<{ id: string; name: string; revenue: number }>;
  avgLTV: number;
  revenueByPlan: Array<{ plan: string; data: number[] }>;
  monthLabels: string[];
}

const PLAN_COLORS: Record<string, string> = {
  starter: "#93c5fd",
  internal: "#cbd5e1",
  unknown: "#d1d5db",
};

function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ value: number }>; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-lg px-3 py-2 shadow-xl text-xs">
      <p className="font-semibold text-foreground">{label}</p>
      <p className="text-foreground/70">{new Intl.NumberFormat("en-IQ").format(payload[0].value)} IQD</p>
    </div>
  );
}

function EmptyChart({ text }: { text: string }) {
  return <p className="text-sm text-foreground/70 py-16 text-center">{text}</p>;
}

const plural = (n: number, one: string, many: string) => `${formatCount(n)} ${n === 1 ? one : many}`;

/** "Still owed: 3,450 IQD (1 shop below zero)": fees earned, not paid yet, never in the fee numbers (r3). */
function owedNote(given: GivenAway | undefined): string | undefined {
  if (!given) return undefined;
  if (given.owedShops === 0) return "No shop is below zero.";
  return `Still owed: ${formatIQD(given.owedNowIqd)} (${plural(given.owedShops, "shop", "shops")} below zero)`;
}

export default function RevenuePage() {
  const pageRead = useQuery<RevenueData>({
    queryKey: ["admin", "revenue"],
    queryFn: async () => {
      const res = await adminFetch("/api/revenue");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    staleTime: 60_000,
    refetchInterval: pollEvery(120_000),
  });
  const { data, isLoading, isError, error, isFetching, refetch } = pageRead;
  // Its own read: the fee numbers load even where the database cannot say yet what was given away.
  const givenRead = useQuery<GivenAway>({
    queryKey: ["admin", "revenue", "given-away"],
    queryFn: async () => {
      const res = await adminFetch("/api/revenue/given-away");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    staleTime: 60_000,
    refetchInterval: pollEvery(120_000),
  });
  const given = givenRead.data;

  if (isError && !data) {
    return <LoadError what="the fee numbers" error={error} onRetry={() => refetch()} retrying={isFetching} />;
  }

  if (isLoading || !data) {
    return (
      <div className="flex items-center justify-center py-32">
        <Loader2 className="w-8 h-8 animate-spin text-foreground/70" />
      </div>
    );
  }

  const totalRevenue = data.mrrWaterfall.reduce((s, m) => s + m.revenue, 0);
  const thisMonthRevenue = data.mrrWaterfall[data.mrrWaterfall.length - 1]?.revenue ?? 0;
  const feesByMonth = new Map(data.mrrWaterfall.map((m) => [m.month, m.revenue]));

  return (
    <div className="p-4 md:p-6 space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-[22px] font-semibold text-foreground">Our fees</h1>
        <p className="text-[13px] text-foreground/70">
          Fees shops paid us: monthly plan, delivered orders and paid messages. Months on Baghdad time.
        </p>
        <StaleLine read={pageRead} what="the fee numbers" className="mt-2" />
      </div>

      {/* KPI Row */}
      <NumberStrip columns={3}>
        <NumberCell label="Fees, last 6 months" value={formatIQD(totalRevenue)} />
        <NumberCell label="Fees, this month so far" value={formatIQD(thisMonthRevenue)} note={owedNote(given)} />
        <NumberCell label="Avg fees per shop, all time" value={formatIQD(data.avgLTV)} />
      </NumberStrip>

      {data.otherCharges > 0 && (
        <p className="text-xs text-foreground/70">
          Not counted as income: {new Intl.NumberFormat("en-IQ").format(data.otherCharges)} IQD of other wallet
          charges in these six months (corrections and test reversals).
        </p>
      )}

      {/* Fees by month */}
      <div className="pastel-card p-5">
        <h2 className="text-sm font-semibold text-foreground/70 uppercase tracking-wider mb-4">
          Fees by month
        </h2>
        {totalRevenue === 0 ? (
          <EmptyChart text="No fees collected in these six months." />
        ) : (
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.mrrWaterfall}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--card-border)" />
                <XAxis dataKey="month" tick={{ fontSize: 13, fill: "var(--foreground)" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 13, fill: "var(--foreground)" }} axisLine={false} tickLine={false} tickFormatter={(v) => `${(v / 1000).toFixed(0)}K`} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="revenue" fill="#86efac" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Given away by month (r2): beside the fees, never added into them */}
      <div className="pastel-card p-5" data-testid="revenue-given-away">
        <h2 className="text-sm font-semibold text-foreground/70 uppercase tracking-wider mb-1">
          Given away by month
        </h2>
        <p className="text-[13px] text-foreground/70 mb-3">
          Free days and credit approved above what a receipt said. Shown beside the fees, never added into them.
        </p>
        <PartReadLine read={givenRead} what="what was given away" className="mb-3" />
        {given ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr>
                  <th className="p-2 text-left text-foreground/70 font-medium">Month</th>
                  <th className="p-2 text-right text-foreground/70 font-medium">Fees</th>
                  <th className="p-2 text-right text-foreground/70 font-medium">Free days</th>
                  <th className="p-2 text-right text-foreground/70 font-medium">Their worth</th>
                  <th className="p-2 text-right text-foreground/70 font-medium">Credit above receipts</th>
                </tr>
              </thead>
              <tbody>
                {given.months.map((m) => (
                  <tr key={m.month} className="border-t border-[var(--card-border)]">
                    <td className="p-2 font-medium text-foreground">{m.month}</td>
                    <td className="p-2 text-right tabular-nums text-foreground">
                      {formatIQD(feesByMonth.get(m.month) ?? 0)}
                    </td>
                    <td className="p-2 text-right tabular-nums text-foreground">
                      {m.gifts === 0 ? "None" : `${plural(m.freeDays, "day", "days")} in ${plural(m.gifts, "gift", "gifts")}`}
                    </td>
                    <td className="p-2 text-right tabular-nums text-foreground">
                      {m.gifts === 0 ? "None" : formatIQD(m.freeDaysWorthIqd)}
                    </td>
                    <td className="p-2 text-right tabular-nums text-foreground">
                      {m.aboveReceiptCount === 0
                        ? "None"
                        : `${formatIQD(m.aboveReceiptIqd)} on ${plural(m.aboveReceiptCount, "receipt", "receipts")}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          !givenRead.isLoadingError && <Loader2 className="w-5 h-5 animate-spin text-foreground/70" aria-label="Loading" />
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Cohort Analysis */}
        <div className="pastel-card p-5">
          <h2 className="text-sm font-semibold text-foreground/70 uppercase tracking-wider mb-4">
            Fees by signup month
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr>
                  <th className="p-2 text-left text-foreground/70 font-medium">Cohort</th>
                  <th className="p-2 text-center text-foreground/70 font-medium">#</th>
                  {[0, 1, 2, 3, 4, 5].map((m) => (
                    <th key={m} className="p-2 text-center text-foreground/70 font-medium">M{m}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.cohorts.map((cohort) => {
                  const maxVal = Math.max(...cohort.months.map((rev) => rev ?? 0), 1);
                  return (
                    <tr key={cohort.cohort} className="border-t border-[var(--card-border)]">
                      <td className="p-2 font-medium text-foreground">{formatMonth(cohort.cohort)}</td>
                      <td className="p-2 text-center text-foreground/70">{cohort.tenantCount}</td>
                      {cohort.months.map((rev, i) => {
                        const intensity = (rev ?? 0) / maxVal;
                        // Blank: the month has not come yet. 0 is a month with no fees; a refund month keeps its minus.
                        return (
                          <td
                            key={i}
                            className="p-2 text-center"
                            title={rev === null ? "Not reached yet" : undefined}
                            style={{
                              backgroundColor:
                                rev !== null && rev > 0 ? `rgba(134, 239, 172, ${0.1 + intensity * 0.6})` : undefined,
                            }}
                          >
                            {rev === null ? "" : formatCount(rev)}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* LTV Distribution */}
        <div className="pastel-card p-5">
          <h2 className="text-sm font-semibold text-foreground/70 uppercase tracking-wider mb-4">
            Shops by fees paid, all time
          </h2>
          <div className="h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.ltvDistribution} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="var(--card-border)" />
                {/* Shops are whole, and "200K-500K" was cut at 70 px (r4-8). */}
                <XAxis type="number" tick={{ fontSize: 13, fill: "var(--foreground)" }} axisLine={false} tickLine={false} allowDecimals={false} />
                <YAxis type="category" dataKey="label" tick={{ fontSize: 13, fill: "var(--foreground)" }} axisLine={false} tickLine={false} width={90} />
                <Tooltip />
                <Bar dataKey="count" fill="#c4b5fd" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Top LTV merchants */}
          <div className="mt-4 pt-3 border-t border-[var(--card-border)]">
            <h3 className="text-xs font-semibold text-foreground/70 mb-2">Top shops by fees paid</h3>
            <div className="space-y-1.5">
              {data.topLTV.slice(0, 5).map((m, i) => (
                <div key={m.id} className="flex items-center gap-2 text-xs">
                  <span className="w-4 text-foreground/70 font-bold">{i + 1}</span>
                  <span className="flex-1 text-foreground font-medium truncate" title={m.name}>{m.name}</span>
                  <span className="text-foreground/70 font-mono">{new Intl.NumberFormat("en-IQ").format(m.revenue)} IQD</span>
                </div>
              ))}
              {data.topLTV.length === 0 && (
                <p className="text-xs text-foreground/70">No shop has paid a fee yet.</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Fees by plan */}
      <div className="pastel-card p-5">
        <h2 className="text-sm font-semibold text-foreground/70 uppercase tracking-wider mb-4">
          Fees by plan (the plan each shop is on today)
        </h2>
        {data.revenueByPlan.length === 0 ? (
          <EmptyChart text="No fees to split by plan yet." />
        ) : (
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={data.monthLabels.map((month, i) => {
                  const point: Record<string, unknown> = { month };
                  data.revenueByPlan.forEach((p) => {
                    point[p.plan] = p.data[i] || 0;
                  });
                  return point;
                })}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--card-border)" />
                <XAxis dataKey="month" tick={{ fontSize: 13, fill: "var(--foreground)" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 13, fill: "var(--foreground)" }} axisLine={false} tickLine={false} tickFormatter={(v) => `${(v / 1000).toFixed(0)}K`} />
                <Tooltip />
                {data.revenueByPlan.map((p) => (
                  <Area
                    key={p.plan}
                    type="monotone"
                    dataKey={p.plan}
                    name={planLabel(p.plan)}
                    stackId="1"
                    fill={PLAN_COLORS[p.plan] || "#d1d5db"}
                    stroke={PLAN_COLORS[p.plan] || "#d1d5db"}
                    fillOpacity={0.7}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
        <div className="flex items-center gap-4 mt-3">
          {data.revenueByPlan.map((p) => (
            <div key={p.plan} className="flex items-center gap-1.5 text-xs text-foreground/70">
              <span className="w-3 h-3 rounded" style={{ backgroundColor: PLAN_COLORS[p.plan] || "#d1d5db" }} />
              <span>{planLabel(p.plan)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
