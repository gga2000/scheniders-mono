"use client";

import { Wallet } from "lucide-react";
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import type { TopUpPattern } from "@/types/dashboard";
import { formatCount, formatIQD } from "@/lib/format";

interface TopUpPatternsProps {
  patterns: TopUpPattern[] | undefined;
}


const CustomTooltip = ({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name: string; value: number }>;
  label?: string;
}) => {
  if (!active || !payload?.length) return null;
  const count = payload.find((p) => p.name === "count")?.value ?? 0;
  const avg = payload.find((p) => p.name === "avgAmount")?.value ?? 0;
  return (
    <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-xl shadow-lg px-3 py-2 text-sm">
      <p className="font-semibold text-foreground mb-1">{label}</p>
      <p className="text-foreground/70">
        Top-ups: <span className="font-semibold text-foreground">{formatCount(count)}</span>
      </p>
      <p className="text-foreground/70">
        Average: <span className="font-semibold text-foreground">{formatIQD(avg)}</span>
      </p>
    </div>
  );
};

function Skeleton() {
  return (
    <div className="h-[220px] w-full rounded-xl bg-gray-200/30 animate-pulse mt-4" />
  );
}

export function TopUpPatterns({ patterns }: TopUpPatternsProps) {
  return (
    <div className="pastel-card flex flex-col p-5">
      {/* Header */}
      <div className="flex items-center gap-2 mb-4">
        <div className="w-8 h-8 rounded-xl bg-[var(--pastel-blue)]/40 flex items-center justify-center">
          <Wallet className="w-4 h-4 text-[var(--ink-blue)]" />
        </div>
        <h3 className="font-bold text-foreground text-sm">Top-up patterns, last 90 days</h3>
      </div>

      {!patterns ? (
        <Skeleton />
      ) : patterns.every((pattern) => pattern.count === 0) ? (
        <p className="text-sm text-foreground/70 text-center py-8">
          No top-ups in the last 90 days.
        </p>
      ) : (
        <>
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-foreground/70">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--pastel-blue)]" aria-hidden="true" />
            Top-ups, left scale
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded-full bg-[var(--ink-amber)]" aria-hidden="true" />
            Average amount in IQD, right scale
          </span>
        </div>
        <div className="min-h-[220px] w-full flex-1">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={patterns}
              margin={{ top: 4, right: 4, left: -20, bottom: 0 }}
            >
              <XAxis
                dataKey="dayLabel"
                tick={{ fontSize: 13, fill: "var(--foreground)" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                yAxisId="left"
                tick={{ fontSize: 13, fill: "var(--foreground)" }}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                tick={{ fontSize: 13, fill: "var(--foreground)" }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) =>
                  v >= 1000 ? `${(v / 1000).toFixed(0)}K` : String(v)
                }
              />
              <Tooltip content={<CustomTooltip />} />
              <Bar
                yAxisId="left"
                dataKey="count"
                fill="var(--pastel-blue)"
                radius={[4, 4, 0, 0]}
                maxBarSize={36}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="avgAmount"
                stroke="var(--ink-amber)"
                strokeWidth={2}
                dot={{ fill: "var(--ink-amber)", r: 3, strokeWidth: 0 }}
                activeDot={{ r: 5 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        </>
      )}
    </div>
  );
}
