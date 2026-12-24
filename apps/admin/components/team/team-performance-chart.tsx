"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { BarChart3 } from "lucide-react";
import type { StaffAction } from "@/types/leads";
import { NumberCell, NumberStrip } from "@/components/shared/number-strip";
import { formatDateKey } from "@/lib/format";
import { addDays, dayOf } from "@/lib/baghdad-day";
import { useLiveTick } from "@/hooks/use-live-tick";

/** Steps on the chart's scale. */
const STEPS = 4;

interface TeamPerformanceChartProps {
  employeeId?: string;
  actions?: StaffAction[];
}

export function TeamPerformanceChart({
  actions = [],
}: TeamPerformanceChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const now = useLiveTick();

  const chartData = useMemo(() => {
    // 14 days on the Baghdad calendar, today last, as every day in the
    // console is counted, so a browser on another clock sees the same buckets.
    // Named "18 Nov" as on every other screen (it read "Nov 18", round 18).
    const today = dayOf(now);
    const days = Array.from({ length: 14 }, (_, i) => {
      const key = addDays(today, i - 13);
      return { key, label: formatDateKey(key, false), count: 0 };
    });

    // Count actions per day
    for (const action of actions) {
      const day = days.find((d) => d.key === dayOf(action.created_at));
      if (day) day.count++;
    }

    return days;
  }, [actions, now]);

  const stats = useMemo(() => {
    const total = chartData.reduce((sum, d) => sum + d.count, 0);
    const avg = chartData.length > 0 ? total / chartData.length : 0;
    const mostActiveDay = [...chartData].sort((a, b) => b.count - a.count)[0];
    return {
      total,
      avg: avg.toFixed(1),
      mostActiveDay: mostActiveDay?.count > 0 ? mostActiveDay : null,
    };
  }, [chartData]);

  // Four equal steps, so the top of the scale is a label too.
  const step = Math.max(1, Math.ceil(Math.max(...chartData.map((d) => d.count)) / STEPS));
  const top = step * STEPS;
  const ticks = Array.from({ length: STEPS + 1 }, (_, i) => i * step);

  return (
    <div className="space-y-4">
      {/* Summary Cards */}
      <NumberStrip columns={3}>
        <NumberCell label="Steps, last 14 days" value={stats.total} />
        <NumberCell label="Steps a day, last 14 days" value={stats.avg} />
        <NumberCell label="Busiest day, last 14 days" value={stats.mostActiveDay
              ? `${stats.mostActiveDay.label} (${stats.mostActiveDay.count})`
              : "None yet"} />
      </NumberStrip>

      {/* Bar Chart */}
      <div className="pastel-card p-5">
        <div className="flex items-center gap-2 mb-5">
          <BarChart3 className="w-4 h-4 text-foreground/70" />
          <h3 className="text-[15px] font-semibold text-foreground">
            Steps a day, last 14 days
          </h3>
        </div>

        <div className="flex">
          {/* Y-axis labels, each at its own height */}
          <div className="relative w-8 shrink-0" style={{ height: 200 }}>
            {ticks.map((tick) => (
              <span
                key={tick}
                className="absolute right-3 translate-y-1/2 text-xs leading-none tabular-nums text-foreground/70"
                style={{ bottom: `${(tick / top) * 100}%` }}
              >
                {tick}
              </span>
            ))}
          </div>

          {/* Chart area */}
          <div className="relative flex-1">
            <div className="pointer-events-none absolute inset-x-0 top-0" style={{ height: 200 }} aria-hidden="true">
              {ticks.map((tick) => (
                <div key={tick} className="absolute inset-x-0 border-t border-foreground/10" style={{ bottom: `${(tick / top) * 100}%` }} />
              ))}
            </div>
            <div
              className="flex items-end gap-1 sm:gap-2"
              style={{ height: 200 }}
            >
              {chartData.map((day, i) => {
                const heightPct = (day.count / top) * 100;
                const isHovered = hoveredIndex === i;
                const isToday = i === chartData.length - 1;

                return (
                  <div
                    key={i}
                    className="flex-1 flex flex-col items-center justify-end relative"
                    style={{ height: "100%" }}
                    onMouseEnter={() => setHoveredIndex(i)}
                    onMouseLeave={() => setHoveredIndex(null)}
                  >
                    {/* Tooltip */}
                    {isHovered && (
                      <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-foreground text-[var(--card-bg)] px-2 py-1 rounded-lg text-xs font-semibold whitespace-nowrap z-10 shadow-lg">
                        {day.count} step{day.count !== 1 ? "s" : ""}
                      </div>
                    )}

                    {/* Bar */}
                    <div
                      className={cn(
                        "w-full rounded-t-md transition-all duration-200 min-h-[2px]",
                        isHovered
                          ? "bg-[var(--primary)]"
                          : isToday
                            ? "bg-[var(--primary)]/80"
                            : day.count > 0
                              ? "bg-[var(--primary)]/40"
                              : "bg-foreground/5"
                      )}
                      style={{ height: `${Math.max(heightPct, 1)}%` }}
                    />
                  </div>
                );
              })}
            </div>

            {/* X-axis labels */}
            <div className="flex gap-1 sm:gap-2 mt-2">
              {chartData.map((day, i) => (
                <div key={i} className="flex-1 text-center">
                  <span
                    className={cn(
                      "text-xs leading-none",
                      i === chartData.length - 1
                        ? "font-semibold text-foreground/70"
                        : "text-foreground/70"
                    )}
                  >
                    {Number(day.key.slice(8))}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
