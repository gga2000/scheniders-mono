"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { DashboardV2Stats } from "@/types/dashboard";

const CustomTooltip = ({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: { bucket: string; count: number } }>;
}) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-xl shadow-lg px-3 py-2 text-sm">
      <p className="font-semibold text-foreground">{d.bucket}</p>
      <p className="text-foreground/70">
        {d.count} merchant{d.count !== 1 ? "s" : ""}
      </p>
    </div>
  );
};

/** The bars of "Merchant lifetime value": how many shops paid how much. */
export function MerchantLTVChart({ distribution }: { distribution: DashboardV2Stats["merchantLTV"]["distribution"] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={distribution}
        margin={{ top: 4, right: 4, left: -20, bottom: 0 }}
      >
        <CartesianGrid
          strokeDasharray="3 3"
          stroke="var(--card-border)"
          vertical={false}
        />
        <XAxis
          dataKey="bucket"
          // "50K-200K" as "50-200K": six of them share one narrow row.
          tickFormatter={(bucket: string) => bucket.replace(/K-(\d+K)$/, "-$1")}
          tick={{ fontSize: 13, fill: "var(--foreground)" }}
          axisLine={false}
          tickLine={false}
          interval={0}
        />
        <YAxis
          tick={{ fontSize: 13, fill: "var(--foreground)" }}
          axisLine={false}
          tickLine={false}
          allowDecimals={false}
        />
        <Tooltip content={<CustomTooltip />} />
        <Bar
          dataKey="count"
          fill="var(--pastel-blue)"
          radius={[4, 4, 0, 0]}
          maxBarSize={36}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
