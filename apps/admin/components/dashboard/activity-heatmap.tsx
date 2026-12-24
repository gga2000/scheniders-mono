"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BarChart3 } from "lucide-react";
import type { ActivityDay } from "@/types/dashboard";
import { formatCount, formatDateKey, formatMonth } from "@/lib/format";

interface ActivityHeatmapProps {
  days: ActivityDay[] | undefined;
}

interface TooltipState {
  x: number;
  y: number;
  date: string;
  count: number;
}

const CELL_SIZE = 12;
/** Taller than wide: the year is one short band beside a tall card. */
const CELL_HEIGHT = 32;
const MIN_WIDTH = 640;
const GAP = 2;
const DAY_LABELS = ["", "Mon", "", "Wed", "", "Fri", ""];

/** Tokens in app/globals.css: the busier the day, the stronger the green, in both themes. */
function getColorLevel(count: number, max: number): string {
  if (count === 0) return "var(--card-border, #e5e7eb)";
  const ratio = count / max;
  if (ratio <= 0.25) return "var(--grow-1)";
  if (ratio <= 0.5) return "var(--grow-2)";
  if (ratio <= 0.75) return "var(--grow-3)";
  return "var(--grow-4)";
}

function SkeletonContent() {
  return (
    <div className="animate-pulse">
      <div className="h-[220px] w-full rounded-xl bg-foreground/[0.06]" />
    </div>
  );
}

export function ActivityHeatmap({ days }: ActivityHeatmapProps) {
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  const summary = useMemo(() => {
    if (!days || days.length === 0) return null;
    const busiest = days.reduce((top, day) => (day.count > top.count ? day : top));
    return {
      total: days.reduce((sum, day) => sum + day.count, 0),
      busiest,
      active: days.filter((day) => day.count > 0).length,
    };
  }, [days]);

  const { grid, weeks, maxCount, monthLabels } = useMemo(() => {
    if (!days || days.length === 0) {
      return { grid: [], weeks: 0, maxCount: 0, monthLabels: [] as { label: string; col: number }[] };
    }

    // Build a map of date -> count
    const countMap = new Map<string, number>();
    for (const d of days) {
      countMap.set(d.date, d.count);
    }

    // Sort dates and figure out range. Every date is a calendar day, so all
    // the math runs in UTC: read at local midnight, toISOString() gave the
    // day before in Baghdad, so each cell showed yesterday's count and
    // today's was never drawn.
    const sortedDates = [...days].sort((a, b) => a.date.localeCompare(b.date));
    const startDate = new Date(sortedDates[0].date + "T00:00:00Z");
    const endDate = new Date(sortedDates[sortedDates.length - 1].date + "T00:00:00Z");

    // Align start to Sunday
    const alignedStart = new Date(startDate);
    alignedStart.setUTCDate(alignedStart.getUTCDate() - alignedStart.getUTCDay());

    // Build grid cells
    const cells: Array<{
      date: string;
      count: number;
      col: number;
      row: number;
    }> = [];

    let mMax = 0;
    const current = new Date(alignedStart);
    const mLabels: { label: string; col: number }[] = [];
    let lastMonth = -1;

    while (current <= endDate) {
      const dateStr = current.toISOString().slice(0, 10);
      const dayOfWeek = current.getUTCDay(); // row
      const diffDays = Math.floor(
        (current.getTime() - alignedStart.getTime()) / (1000 * 60 * 60 * 24)
      );
      const col = Math.floor(diffDays / 7);

      const count = countMap.get(dateStr) ?? 0;
      if (count > mMax) mMax = count;

      // Track month boundaries
      const month = current.getUTCMonth();
      if (month !== lastMonth) {
        mLabels.push({ label: formatMonth(dateStr.slice(0, 7), false), col });
        lastMonth = month;
      }

      cells.push({ date: dateStr, count, col, row: dayOfWeek });
      current.setUTCDate(current.getUTCDate() + 1);
    }

    const totalWeeks = cells.length > 0 ? cells[cells.length - 1].col + 1 : 0;

    return {
      grid: cells,
      weeks: totalWeeks,
      maxCount: mMax,
      // The year opens in the last days of a month: its name would print over the next one's.
      monthLabels: mLabels.filter((label, i) => i > 0 || !mLabels[1] || mLabels[1].col - label.col >= 3),
    };
  }, [days]);

  // The year scales to the tile's width; below MIN_WIDTH it scrolls, and it
  // opens on the newest week rather than hiding it off the right edge.
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [weeks]);

  const labelWidth = 34;
  const headerHeight = 20;
  const svgWidth = labelWidth + weeks * (CELL_SIZE + GAP);
  const svgHeight = headerHeight + 7 * (CELL_HEIGHT + GAP);

  return (
    <div className="pastel-card flex flex-col p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-[var(--pastel-green)]/40 flex items-center justify-center">
            <BarChart3 className="w-4 h-4 text-[var(--ink-green)]" />
          </div>
          <h3 className="font-bold text-foreground text-sm">Platform activity, last 12 months</h3>
        </div>
        {/* Color scale legend */}
        <div className="flex items-center gap-1 text-xs text-foreground/70">
          <span>Less</span>
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => (
            <span
              key={ratio}
              className="inline-block rounded-sm"
              style={{
                width: 10,
                height: 10,
                backgroundColor: getColorLevel(
                  ratio * (maxCount || 1),
                  maxCount || 1
                ),
              }}
            />
          ))}
          <span>More</span>
        </div>
      </div>

      {!days ? (
        <SkeletonContent />
      ) : days.length === 0 ? (
        <p className="text-sm text-foreground/70 py-6 text-center">
          No activity data yet.
        </p>
      ) : (
        <div ref={scrollRef} className="relative -mx-2 overflow-x-auto px-2">
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            width="100%"
            className="block"
            style={{ minWidth: MIN_WIDTH }}
          >
            {/* Month labels */}
            {monthLabels.map((m, i) => (
              <text
                key={i}
                x={labelWidth + m.col * (CELL_SIZE + GAP)}
                y={14}
                className="fill-[var(--muted)]"
                style={{ fontSize: 13 }}
              >
                {m.label}
              </text>
            ))}

            {/* Day labels */}
            {DAY_LABELS.map((label, i) =>
              label ? (
                <text
                  key={i}
                  x={0}
                  y={headerHeight + i * (CELL_HEIGHT + GAP) + CELL_HEIGHT / 2 + 5}
                  className="fill-[var(--muted)]"
                  style={{ fontSize: 13 }}
                >
                  {label}
                </text>
              ) : null
            )}

            {/* Cells */}
            {grid.map((cell) => (
              <rect
                key={cell.date}
                x={labelWidth + cell.col * (CELL_SIZE + GAP)}
                y={headerHeight + cell.row * (CELL_HEIGHT + GAP)}
                width={CELL_SIZE}
                height={CELL_HEIGHT}
                rx={2}
                fill={getColorLevel(cell.count, maxCount)}
                className="cursor-pointer transition-opacity hover:opacity-80"
                onMouseEnter={(e) => {
                  const rect = (e.target as SVGRectElement).getBoundingClientRect();
                  setTooltip({
                    x: rect.left + rect.width / 2,
                    y: rect.top,
                    date: cell.date,
                    count: cell.count,
                  });
                }}
                onMouseLeave={() => setTooltip(null)}
              />
            ))}
          </svg>

          {/* Tooltip */}
          {tooltip && (
            <div
              className="fixed z-50 bg-[var(--card-bg)] border border-[var(--card-border)] rounded-lg shadow-xl px-2.5 py-1.5 text-xs pointer-events-none"
              style={{
                left: tooltip.x,
                top: tooltip.y - 36,
                transform: "translateX(-50%)",
              }}
            >
              <span className="font-semibold text-foreground">
                {formatCount(tooltip.count)} {tooltip.count === 1 ? "order" : "orders"}
              </span>
              <span className="text-foreground/70 ml-1.5">{formatDateKey(tooltip.date)}</span>
            </div>
          )}
        </div>
      )}
      {summary && summary.total > 0 && (
        <dl className="mt-auto grid grid-cols-3 gap-4 pt-5">
          <Fact label="Orders in the year" value={formatCount(summary.total)} />
          <Fact label="Busiest day" value={formatCount(summary.busiest.count)} note={formatDateKey(summary.busiest.date)} />
          <Fact label="Days with an order" value={formatCount(summary.active)} note={`of ${formatCount(days?.length ?? 0)}`} />
        </dl>
      )}
    </div>
  );
}

function Fact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dt className="text-xs text-foreground/70">{label}</dt>
      <dd className="mt-0.5 text-xl font-bold tabular-nums tracking-tight text-foreground">
        {value}
        {note && <span className="ml-2 text-xs font-medium tracking-normal text-foreground/70">{note}</span>}
      </dd>
    </div>
  );
}
