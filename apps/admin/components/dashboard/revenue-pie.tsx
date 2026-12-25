"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { RevenueSlice } from "@/types/dashboard";
import { formatIQD } from "@/lib/format";

const CustomTooltip = ({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ name: string; value: number; payload: RevenueSlice }>;
}) => {
  if (!active || !payload?.length) return null;
  const data = payload[0];
  return (
    <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-xl shadow-xl p-3 text-sm">
      <p className="font-semibold text-foreground">{data.name}</p>
      <p className="text-foreground/70">{formatIQD(data.value)}</p>
    </div>
  );
};

/** The ring of "Our fees by plan". Its total and its names are drawn by the card. */
export function RevenuePie({ slices }: { slices: RevenueSlice[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie
          data={slices}
          cx="50%"
          cy="50%"
          innerRadius={58}
          outerRadius={86}
          paddingAngle={2}
          dataKey="value"
          nameKey="label"
          strokeWidth={0}
          isAnimationActive={false}
        >
          {slices.map((slice, idx) => (
            <Cell key={idx} fill={slice.color} />
          ))}
        </Pie>
        <Tooltip content={<CustomTooltip />} />
      </PieChart>
    </ResponsiveContainer>
  );
}
