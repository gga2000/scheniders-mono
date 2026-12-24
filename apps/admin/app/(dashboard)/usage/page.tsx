"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Calendar, Clock, PackageOpen, TrendingUp } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
} from "recharts";
import { AnimatedCounter } from "@/components/shared/animated-counter";
import { cn } from "@/lib/utils";
import { ChartTooltip, EmptyState, PageHead, SkeletonRows } from "@/components/shared/kit";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { formatCount, formatDateKey, formatDay, formatMonth } from "@/lib/format";
import { adminFetch } from "@/lib/admin-fetch";
import { okOrLoadFailure, pollEvery } from "@/lib/load-failure";

interface UsageData {
  heatmapData: Array<{ date: string; count: number }>;
  hourlyCounts: number[];
  busiestDays: Array<{ date: string; count: number }>;
  quietestDays: Array<{ date: string; count: number }>;
  weeklyTrend: Array<{ week: string; count: number }>;
  totalOrders: number;
}

/** A week on the line: its whole piece, and the dashed one to the week still running. */
type WeekPoint = { week: string; count: number; closed: number | null; running: number | null };

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "09:00"; the hour after 23 is "00:00". */
const hourName = (hour: number) => `${String(hour % 24).padStart(2, "0")}:00`;

const orderCount = (n: number) => `${formatCount(n)} ${n === 1 ? "order" : "orders"}`;

function getHeatmapColor(count: number, maxCount: number): string {
  if (count === 0) return "bg-foreground/[0.03]";
  const ratio = count / maxCount;
  if (ratio < 0.15) return "bg-green-500/15";
  if (ratio < 0.3) return "bg-green-200 dark:bg-green-800/40";
  if (ratio < 0.5) return "bg-green-300 dark:bg-green-700/50";
  if (ratio < 0.7) return "bg-green-400 dark:bg-green-600/60";
  if (ratio < 0.85) return "bg-green-500 dark:bg-green-500/70";
  return "bg-green-600 dark:bg-green-400/80";
}

/** Each month's first week. A month cut to one or two weeks at the year's start has no room for its name. */
function monthStarts(weeks: ReadonlyArray<ReadonlyArray<{ date: string }>>): Array<{ key: string; week: number }> {
  const starts: Array<{ key: string; week: number }> = [];
  weeks.forEach((week, at) => {
    const key = week[0].date.slice(0, 7);
    if (starts.at(-1)?.key !== key) starts.push({ key, week: at });
  });
  return starts.filter((month, i) => i === starts.length - 1 || starts[i + 1].week - month.week > 2);
}

export default function UsagePage() {
  const pageRead = useQuery<UsageData>({
    queryKey: ["admin", "usage"],
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch("/api/usage"), "the order counts");
      return res.json();
    },
    staleTime: 60_000,
    refetchInterval: pollEvery(120_000),
  });
  const { data, isLoading, isError, error, isFetching, refetch } = pageRead;

  const heatmapData = data?.heatmapData;

  // Build week grid for heatmap
  const heatmapGrid = useMemo(() => {
    if (!heatmapData) return [];

    const weeks: Array<Array<{ date: string; count: number; dayOfWeek: number }>> = [];
    let currentWeek: Array<{ date: string; count: number; dayOfWeek: number }> = [];

    heatmapData.forEach((day) => {
      // A day key is a Baghdad calendar day: read it as a plain date, not in the browser's zone.
      const d = new Date(day.date);
      const dow = d.getUTCDay();

      if (dow === 0 && currentWeek.length > 0) {
        weeks.push(currentWeek);
        currentWeek = [];
      }

      currentWeek.push({ ...day, dayOfWeek: dow });
    });

    if (currentWeek.length > 0) weeks.push(currentWeek);
    return weeks;
  }, [heatmapData]);

  const maxCount = useMemo(() => Math.max(1, ...(heatmapData?.map((d) => d.count) || [1])), [heatmapData]);

  const header = (
    <>
      <PageHead title="Orders by hour" note="Orders per day and hour, Baghdad time, last 365 days.">
        {data && (
          <p className="flex items-baseline gap-2">
            <AnimatedCounter value={data.totalOrders} className="text-lg font-bold text-foreground" />
            <span className="text-sm text-foreground/70">{data.totalOrders === 1 ? "order" : "orders"} in 365 days</span>
          </p>
        )}
      </PageHead>
      <StaleLine read={pageRead} what="the order counts" />
    </>
  );

  if (isError && !data) {
    return (
      <div className="p-4 md:p-6 space-y-5">
        {header}
        <LoadError what="the order counts" error={error} onRetry={() => refetch()} retrying={isFetching} />
      </div>
    );
  }

  if (isLoading || !data) {
    return (
      <div className="p-4 md:p-6 space-y-5">
        {header}
        <SkeletonRows count={1} row="h-60" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <SkeletonRows count={1} row="h-72" />
          <SkeletonRows count={1} row="h-72" />
        </div>
      </div>
    );
  }

  if (data.totalOrders === 0) {
    return (
      <div className="p-4 md:p-6 space-y-5">
        {header}
        <div className="pastel-card">
          <EmptyState icon={PackageOpen} title="No orders in the last year">
            The year, the hours and the busiest days fill in from the first order.
          </EmptyState>
        </div>
      </div>
    );
  }

  // The year of the week in progress: a week tick names its year only when it is another one.
  const runningWeek = data.weeklyTrend.at(-1)?.week;
  const lastWeek = data.weeklyTrend.length - 1;
  const weekPoints: WeekPoint[] = data.weeklyTrend.map((point, i) => ({
    ...point,
    closed: i < lastWeek ? point.count : null,
    running: i >= lastWeek - 1 ? point.count : null,
  }));
  const thisYear = data.weeklyTrend.at(-1)?.week.slice(0, 4);

  return (
    <div className="p-4 md:p-6 space-y-5">
      {header}

      {/* Heatmap */}
      <div className="pastel-card p-5 overflow-x-auto">
        <h2 className="text-[15px] font-semibold text-foreground mb-4 flex items-center gap-2">
          <Calendar className="w-4 h-4" />
          Orders each day
        </h2>

        {/* The weeks share the card's width, so the newest one is always on screen. */}
        <div className="min-w-[760px]">
          <div
            className="grid gap-0.5"
            style={{ gridTemplateColumns: `28px repeat(${heatmapGrid.length}, minmax(0, 1fr))` }}
          >
            {/* Month labels: each sits over the first week of its month */}
            {monthStarts(heatmapGrid).map((month) => (
              <span
                key={month.key}
                className="whitespace-nowrap text-xs text-foreground/70"
                style={{ gridRow: 1, gridColumn: `${month.week + 2} / span 3` }}
              >
                {formatMonth(month.key, false)}
              </span>
            ))}

            {DAY_LABELS.map(
              (label, i) =>
                i % 2 === 1 && (
                  <span
                    key={label}
                    className="self-center text-xs leading-none text-foreground/70"
                    style={{ gridRow: i + 2, gridColumn: 1 }}
                  >
                    {label}
                  </span>
                ),
            )}

            {heatmapGrid.map((week, wi) =>
              week.map((cell) => (
                <div
                  key={cell.date}
                  className={cn("aspect-square rounded-[2px] transition-colors", getHeatmapColor(cell.count, maxCount))}
                  style={{ gridRow: cell.dayOfWeek + 2, gridColumn: wi + 2 }}
                  title={`${formatDateKey(cell.date)}: ${orderCount(cell.count)}`}
                />
              )),
            )}
          </div>

          {/* Legend */}
          <div className="flex items-center gap-1 mt-3 ml-[30px]">
            <span className="text-xs text-foreground/70">Less</span>
            {[0, 0.15, 0.3, 0.5, 0.7, 0.85, 1].map((ratio) => (
              <div
                key={ratio}
                className={cn(
                  "w-4 h-4 rounded-[2px]",
                  getHeatmapColor(Math.ceil(ratio * maxCount), maxCount),
                )}
              />
            ))}
            <span className="text-xs text-foreground/70">More</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Hourly Distribution */}
        <div className="pastel-card p-5">
          <h2 className="text-[15px] font-semibold text-foreground mb-4 flex items-center gap-2">
            <Clock className="w-4 h-4" />
            Orders by hour of the day
          </h2>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.hourlyCounts.map((count, hour) => ({ hour: hourName(hour), count }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--card-border)" />
                <XAxis dataKey="hour" tick={{ fontSize: 13, fill: "var(--foreground)" }} axisLine={false} tickLine={false} interval={2} />
                <YAxis tick={{ fontSize: 13, fill: "var(--foreground)" }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  cursor={{ fill: "var(--foreground)", fillOpacity: 0.05 }}
                  content={
                    <ChartTooltip<{ hour: string; count: number }>
                      name={(row) => `${row.hour} to ${hourName(Number(row.hour.slice(0, 2)) + 1)}`}
                      format={(row) => orderCount(row.count)}
                    />
                  }
                />
                <Bar dataKey="count" fill="#fcd34d" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Weekly Trend */}
        <div className="pastel-card p-5">
          <h2 className="text-[15px] font-semibold text-foreground mb-4 flex items-center gap-2">
            <TrendingUp className="w-4 h-4" />
            Orders each week
          </h2>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={weekPoints}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--card-border)" />
                {/* Week keys ("2025-11-23") printed raw ran into each other and off the edge (r4-8). */}
                <XAxis
                  dataKey="week"
                  tick={{ fontSize: 13, fill: "var(--foreground)" }}
                  axisLine={false}
                  tickLine={false}
                  interval="equidistantPreserveStart"
                  minTickGap={20}
                  tickFormatter={(week: string) => formatDateKey(week, week.slice(0, 4) !== thisYear)}
                />
                <YAxis tick={{ fontSize: 13, fill: "var(--foreground)" }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  cursor={{ stroke: "var(--card-border)" }}
                  content={
                    <ChartTooltip<WeekPoint>
                      name={(row) => `Week of ${formatDateKey(row.week)}`}
                      format={(row) => `${orderCount(row.count)}${row.week === runningWeek ? " so far" : ""}`}
                    />
                  }
                />
                <Line type="monotone" dataKey="closed" stroke="var(--foreground)" strokeWidth={2} dot={false} />
                {/* The week still running is not over: its last piece is dashed, not a fall. */}
                <Line type="monotone" dataKey="running" stroke="var(--foreground)" strokeWidth={2} strokeDasharray="4 4" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Busiest Days */}
        <div className="pastel-card p-5">
          <h2 className="text-[15px] font-semibold text-foreground mb-3">
            10 busiest days
          </h2>
          <div className="space-y-2">
            {data.busiestDays.map((day, i) => (
              <div key={day.date} className="flex items-center gap-3 text-sm">
                <span className="w-5 text-foreground/70 font-bold text-right">{i + 1}</span>
                <span className="flex-1 font-medium text-foreground">
                  {formatDay(day.date)}
                </span>
                <span className="text-foreground/70 tabular-nums">{orderCount(day.count)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Quietest Days */}
        <div className="pastel-card p-5">
          <h2 className="text-[15px] font-semibold text-foreground mb-3">
            10 quietest days
          </h2>
          <div className="space-y-2">
            {data.quietestDays.map((day, i) => (
              <div key={day.date} className="flex items-center gap-3 text-sm">
                <span className="w-5 text-foreground/70 font-bold text-right">{i + 1}</span>
                <span className="flex-1 font-medium text-foreground">
                  {formatDay(day.date)}
                </span>
                <span className="text-foreground/70 tabular-nums">{orderCount(day.count)}</span>
              </div>
            ))}
            {data.quietestDays.length === 0 && (
              <p className="text-sm text-foreground/70 text-center py-4">Shows after more than 10 days with orders.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
