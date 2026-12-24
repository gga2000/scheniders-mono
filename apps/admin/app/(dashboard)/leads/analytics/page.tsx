"use client";

import { cn } from "@/lib/utils";
import { NumberCell, NumberStrip } from "@/components/shared/number-strip";
import { formatCount, formatIQD, formatMonth } from "@/lib/format";
import { useLeadAnalytics } from "@/hooks/use-lead-analytics";
import { StaleLine } from "@/components/shared/stale-line";
import { LoadError } from "@/components/shared/load-error";
import { EmptyState, MeterRow, PageHead, Panel, SkeletonRows, TABLE_HEAD } from "@/components/shared/kit";
import { industryLabel } from "@/components/leads/lead-chips";
import { shortCount } from "@/components/leads/leads-count";
import { LEAD_STATUS_CONFIG, LEAD_TIER_CONFIG, PLATFORM_CONFIG } from "@/types/leads";
import type { LeadSourcePlatform, LeadStatus, LeadTier } from "@/types/leads";
import { BarChart3 } from "lucide-react";

/** The way a lead goes. Lost is not a step on it, so it stands apart. */
const STEPS: LeadStatus[] = ["new", "contacted", "interested", "store_built", "converted"];

const TIER_ORDER: LeadTier[] = ["bronze", "silver", "gold", "diamond", "legendary"];

/** "12, 26%": a count and its share of all the leads. */
function withShare(count: number, total: number) {
  return (
    <>
      <span className="inline-block min-w-[3ch]">{formatCount(count)}</span>
      <span className="ml-2 inline-block w-10 text-right font-normal text-foreground/70">
        {total > 0 ? Math.round((count / total) * 100) : 0}%
      </span>
    </>
  );
}

/** Billions and millions short, so the number stays on one line; the whole of it on hover. */
function shortIQD(amount: number): string {
  if (amount >= 1_000_000_000) return `${Number((amount / 1_000_000_000).toFixed(2))}B IQD`;
  if (amount >= 1_000_000) return `${Number((amount / 1_000_000).toFixed(1))}M IQD`;
  return formatIQD(amount);
}

function LoadingState() {
  return (
    <div className="space-y-5">
      <SkeletonRows count={1} row="h-28" />
      <SkeletonRows count={1} row="h-60" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SkeletonRows count={1} row="h-60" />
        <SkeletonRows count={1} row="h-60" />
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────

export default function LeadAnalyticsPage() {
  const numbersRead = useLeadAnalytics();
  const { data, isError, error, refetch, isFetching } = numbersRead;

  return (
    <div className="space-y-5 p-5 sm:p-6">
      {/* The menu calls this page Lead numbers (board n3, one name). */}
      <PageHead title="Lead numbers" note="Where every lead stands, where they came from, and how many became shops." />
      <StaleLine read={numbersRead} what="the lead numbers" />

      {/* Content */}
      {isError && !data ? (
        <LoadError what="the lead numbers" error={error} onRetry={() => refetch()} retrying={isFetching} />
      ) : !data ? (
        <LoadingState />
      ) : data.total_leads === 0 ? (
        <EmptyState icon={BarChart3} title="No leads yet">
          The numbers start with the first lead you add on Leads.
        </EmptyState>
      ) : (
        <AnalyticsDashboard data={data} />
      )}
    </div>
  );
}

// ── Dashboard content (when data exists) ──────────────────────────────

function AnalyticsDashboard({
  data,
}: {
  data: NonNullable<ReturnType<typeof useLeadAnalytics>["data"]>;
}) {
  const total = data.total_leads;
  const statusCount = (status: LeadStatus) => data.by_status[status] ?? 0;
  const mostInStep = Math.max(...STEPS.map(statusCount));

  const platforms = Object.entries(data.by_platform)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 10);
  const industries = [...data.by_industry].sort((a, b) => b.count - a.count);
  const mostInTier = Math.max(...TIER_ORDER.map((t) => data.by_tier[t] ?? 0));

  const trendMax = Math.max(...data.monthly_trends.map((m) => Math.max(m.added, m.converted)), 1);

  return (
    <div className="space-y-5">
      {/* ── Headline numbers, one surface (board v6) ───────────── */}
      <NumberStrip columns={4} label="Lead numbers">
        <NumberCell label="Leads, now" value={formatCount(data.total_leads)} />
        <NumberCell label="Became a shop, all time" value={`${data.conversion_rate.toFixed(1)}%`} note="of all leads" />
        <NumberCell
          label="Days from lead to shop, average"
          value={
            data.avg_time_to_convert_days === null
              ? "None yet"
              : `${data.avg_time_to_convert_days} ${data.avg_time_to_convert_days === 1 ? "day" : "days"}`
          }
          note={data.avg_time_to_convert_days === null ? "No lead has become a shop yet" : undefined}
        />
        {/* The sum leaves out converted and lost leads (api/leads/analytics), and each lead gives its monthly sales. */}
        <NumberCell label="Est. monthly sales, open leads" value={<span title={formatIQD(data.total_estimated_revenue)}>{shortIQD(data.total_estimated_revenue)}</span>} />
      </NumberStrip>

      <Panel title="Where leads stand">
        {STEPS.map((status) => (
          <MeterRow
            key={status}
            label={LEAD_STATUS_CONFIG[status].label}
            value={statusCount(status)}
            max={statusCount(status) === 0 ? 0 : mostInStep}
            shown={withShare(statusCount(status), total)}
          />
        ))}
        <div className="mt-2 border-t border-[var(--card-border)] pt-2">
          <MeterRow
            label={LEAD_STATUS_CONFIG.lost.label}
            value={statusCount("lost")}
            max={statusCount("lost") === 0 ? 0 : Math.max(mostInStep, statusCount("lost"))}
            shown={withShare(statusCount("lost"), total)}
            barClassName="bg-foreground/30"
          />
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title="Where we found them">
          {platforms.map(([platform, count]) => (
            <MeterRow
              key={platform}
              label={PLATFORM_CONFIG[platform as LeadSourcePlatform]?.label ?? platform}
              value={count}
              max={platforms[0][1]}
              shown={withShare(count, total)}
            />
          ))}
        </Panel>

        <Panel title="By size of their page">
          {TIER_ORDER.map((tier) => {
            const count = data.by_tier[tier] ?? 0;
            const { label, minFollowers } = LEAD_TIER_CONFIG[tier];
            return (
              <MeterRow
                key={tier}
                label={minFollowers > 0 ? `${label}, ${shortCount(minFollowers)}+` : label}
                value={count}
                max={count === 0 ? 0 : mostInTier}
                shown={withShare(count, total)}
              />
            );
          })}
          <p className="mt-2 text-xs text-foreground/70">The number beside each size is its fewest followers.</p>
        </Panel>
      </div>

      <Panel title="What they sell">
        {industries.map((entry) => {
          // The name the leads table shows; the English one is on hover, as there.
          const whole = industryLabel({ name: entry.industry_name, name_ar: entry.industry_name_ar });
          return (
            <MeterRow
              key={entry.industry_name}
              label={
                <span className="name-dir block truncate" title={whole}>
                  {entry.industry_name === "Uncategorized" ? "No industry" : entry.industry_name_ar || entry.industry_name}
                </span>
              }
              labelTitle={whole}
              value={entry.count}
              max={industries[0].count}
              shown={withShare(entry.count, total)}
            />
          );
        })}
      </Panel>

      <Panel
        title="Month by month"
        aside={
          <div className="flex items-center gap-4 text-xs text-foreground/70">
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm bg-foreground/25" /> Added
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm bg-foreground/80" /> Became a shop
            </span>
          </div>
        }
      >
        <div className="flex h-48 items-stretch gap-3">
          {data.monthly_trends.map((month) => (
            <div key={month.month} className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex flex-1 items-stretch justify-center gap-1.5">
                <MonthBar count={month.added} max={trendMax} className="bg-foreground/25" />
                <MonthBar count={month.converted} max={trendMax} className="bg-foreground/80" />
              </div>
              <span className="truncate text-center text-xs text-foreground/70" title={formatMonth(month.month)}>
                {formatMonth(month.month, false)}
              </span>
            </div>
          ))}
        </div>
      </Panel>

      {/* No commission here: the server sends 0 for everyone (api/leads/analytics), which reads as "earned nothing". */}
      <section aria-label="Who brings leads" className="pastel-card overflow-hidden">
        <h2 className="px-5 pb-3 pt-5 text-[15px] font-semibold text-foreground">Who brings leads</h2>
        {data.top_employees.length > 0 ? (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--card-border)]">
                <th className={cn(TABLE_HEAD, "w-16 pl-5 text-left")}>#</th>
                <th className={cn(TABLE_HEAD, "text-left")}>Name</th>
                <th className={cn(TABLE_HEAD, "text-right")}>Leads added</th>
                <th className={cn(TABLE_HEAD, "pr-5 text-right")}>Became a shop</th>
              </tr>
            </thead>
            <tbody>
              {/* In the server's order: most made shops, then most leads added. */}
              {data.top_employees.map((person, i) => (
                <tr key={person.user_id} className="border-b border-[var(--card-border)] last:border-0">
                  <td className="py-3 pl-5 pr-4 tabular-nums text-foreground/70">{i + 1}</td>
                  <td className="px-4 py-3">
                    <span className="name-dir block font-semibold text-foreground">{person.display_name ?? "No name"}</span>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums text-foreground">{formatCount(person.leads_added)}</td>
                  <td className="py-3 pl-4 pr-5 text-right font-semibold tabular-nums text-foreground">
                    {formatCount(person.leads_converted)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="px-5 pb-6 text-sm text-foreground/70">Nobody has added a lead yet.</p>
        )}
      </section>
    </div>
  );
}

/** One month's bar with its number on top; a month with none keeps its 0 and no bar. */
function MonthBar({ count, max, className }: { count: number; max: number; className: string }) {
  return (
    <div className="flex w-full max-w-12 flex-col items-center justify-end">
      <span className="text-xs font-semibold tabular-nums text-foreground">{formatCount(count)}</span>
      {count > 0 && (
        <div className="relative w-full" style={{ height: `${Math.max((count / max) * 80, 2)}%` }}>
          <div className={cn("absolute inset-0 rounded-t-md", className)} />
        </div>
      )}
    </div>
  );
}
