"use client";

import { Bar, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TopUpPattern } from "@/types/dashboard";
import { formatCount, formatIQD } from "@/lib/format";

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

/** Top-ups as bars and their average amount as a line, by day of the week. */
export function TopUpPatternsChart({ patterns }: { patterns: TopUpPattern[] }) {
  return (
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
  );
}
