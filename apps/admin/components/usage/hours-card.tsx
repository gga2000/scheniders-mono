"use client";

import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip } from "@/components/shared/kit";
import { busiestHours, tooFewWords } from "@/components/usage/busiest";
import { formatCount } from "@/lib/format";

type HourPoint = { hour: number; name: string; count: number };

/** "09:00"; the hour after 23 is "00:00". */
const hourName = (hour: number) => `${String(hour % 24).padStart(2, "0")}:00`;
const orderCount = (n: number) => `${formatCount(n)} ${n === 1 ? "order" : "orders"}`;

/** The page's answer: which hours of the day bring the orders, named in the title and drawn stronger in the chart. */
export function HoursCard({ hourlyCounts }: { hourlyCounts: number[] }) {
  const busiest = busiestHours(hourlyCounts);
  const total = hourlyCounts.reduce((sum, n) => sum + n, 0);
  const points: HourPoint[] = hourlyCounts.map((count, hour) => ({ hour, name: hourName(hour), count }));

  return (
    <section aria-label="Orders by hour of the day" className="pastel-card p-5">
      <h2 className="text-[20px] font-bold tracking-tight text-foreground">
        {busiest ? `Busiest: ${busiest.words}` : "Too few orders to name a busiest hour"}
      </h2>
      <p className="mb-4 mt-0.5 text-[13px] text-foreground/70">
        {busiest
          ? `${Math.round(busiest.share * 100)}% of orders come in these two hours. Orders by hour of the day, Baghdad time.`
          : tooFewWords(total)}
      </p>
      <div className="h-[240px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={points} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--card-border)" vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 13, fill: "var(--foreground)" }} axisLine={false} tickLine={false} interval={2} />
            <YAxis
              width={48}
              tick={{ fontSize: 13, fill: "var(--foreground)" }}
              axisLine={false}
              tickLine={false}
              allowDecimals={false}
              tickFormatter={formatCount}
            />
            <Tooltip
              cursor={{ fill: "var(--foreground)", fillOpacity: 0.05 }}
              content={<ChartTooltip<HourPoint> name={(row) => `${row.name} to ${hourName(row.hour + 1)}`} format={(row) => orderCount(row.count)} />}
            />
            <Bar dataKey="count" radius={[4, 4, 0, 0]}>
              {points.map((point) => (
                <Cell key={point.hour} fill="#fcd34d" fillOpacity={busiest && !busiest.hours.includes(point.hour) ? 0.45 : 1} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
