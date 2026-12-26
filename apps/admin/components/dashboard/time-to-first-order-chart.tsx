"use client";

import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TimeToFirstOrderBucket } from "@/types/dashboard";

/** The API's names are too long to stand side by side under the bars; the pointer shows them in full. */
const SHORT_LABELS: Readonly<Record<string, string>> = {
  "Same Day": "0d",
  "1-3 Days": "3d",
  "4-7 Days": "7d",
  "1-2 Weeks": "2w",
  "2-4 Weeks": "4w",
  "> 1 Month": "1m+",
};

const CustomTooltip = ({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: TimeToFirstOrderBucket }>;
}) => {
  if (!active || !payload?.length) return null;
  const bucket = payload[0].payload;
  return (
    <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-xl shadow-lg px-3 py-2 text-sm">
      <p className="font-semibold text-foreground">{bucket.label}</p>
      <p className="text-foreground/70">
        {bucket.count} merchant{bucket.count !== 1 ? "s" : ""}
      </p>
    </div>
  );
};

/** The bars of "Time to first order". */
export function TimeToFirstOrderChart({ buckets }: { buckets: TimeToFirstOrderBucket[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={buckets}
        margin={{ top: 4, right: 4, left: -24, bottom: 0 }}
      >
        <CartesianGrid
          strokeDasharray="3 3"
          stroke="var(--card-border)"
          vertical={false}
        />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 13, fill: "var(--foreground)" }}
          axisLine={false}
          tickLine={false}
          interval={0}
          tickFormatter={(label: string) => SHORT_LABELS[label] ?? label}
        />
        <YAxis
          tick={{ fontSize: 13, fill: "var(--foreground)" }}
          axisLine={false}
          tickLine={false}
          allowDecimals={false}
        />
        <Tooltip content={<CustomTooltip />} />
        <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={40}>
          {buckets.map((b, idx) => (
            <Cell
              key={idx}
              fill={b.isHighlight ? "var(--pastel-pink)" : "var(--pastel-blue)"}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
