"use client";

import { TrendingUp } from "lucide-react";
import { DeltaChip } from "@/components/shared/delta-chip";
import { formatCount } from "@/lib/format";
import type { GrowthMetric } from "@/types/dashboard";

interface GrowthMetricsProps {
  growth: GrowthMetric[] | undefined;
}

function formatNumber(metric: GrowthMetric, value: number | null): string {
  if (value === null) return "\u2014";
  if (metric.unit === "%") {
    return value.toFixed(1) + "%";
  }
  return formatCount(value);
}

function SkeletonCard() {
  return (
    <div className="rounded-2xl border border-[var(--card-border)] p-4 animate-pulse">
      <div className="h-3 w-20 rounded bg-foreground/[0.08] mb-3" />
      <div className="h-6 w-24 rounded-lg bg-foreground/[0.1] mb-2" />
      <div className="h-3 w-16 rounded bg-foreground/[0.06]" />
    </div>
  );
}

export function GrowthMetrics({ growth }: GrowthMetricsProps) {
  return (
    <div className="pastel-card flex flex-col p-5">
      {/* Header */}
      <div className="flex items-center gap-2 mb-4">
        <div className="w-8 h-8 rounded-xl bg-[var(--pastel-green)]/40 flex items-center justify-center">
          <TrendingUp className="w-4 h-4 text-[var(--ink-green)]" />
        </div>
        <h3 className="font-bold text-foreground text-sm">
          Growth, last 7 days
        </h3>
      </div>

      {!growth ? (
        <div className="grid flex-1 auto-rows-fr gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : growth.length === 0 ? (
        <p className="text-sm text-foreground/70 py-6 text-center">
          No growth data available.
        </p>
      ) : (
        <div className="grid flex-1 auto-rows-fr gap-3">
          {growth.map((metric) => {
            return (
              <div
                key={metric.label}
                className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 flex flex-col justify-center"
              >
                <p className="text-xs font-semibold text-foreground/70 mb-2">
                  {metric.label}
                </p>
                <p className="whitespace-nowrap text-xl font-bold tracking-tight text-foreground tabular-nums">
                  {formatNumber(metric, metric.current)}
                  {metric.isFinancial && metric.current !== null && <span className="ml-1 text-xs font-semibold text-foreground/70">IQD</span>}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="whitespace-nowrap text-xs text-foreground/70 tabular-nums">
                    {metric.current === null && metric.emptyNote
                      ? metric.emptyNote
                      : `7 days before: ${formatNumber(metric, metric.previous)}`}
                  </span>
                  <DeltaChip deltaPct={metric.deltaPct} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
