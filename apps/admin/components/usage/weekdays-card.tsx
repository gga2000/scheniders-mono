import { CalendarDays } from "lucide-react";
import { MeterRow } from "@/components/shared/kit";
import { busiestWeekday, weekdayOrders } from "@/components/usage/busiest";
import { formatCount } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Which days of the week bring the orders, Sunday to Saturday, the busiest one drawn stronger. */
export function WeekdaysCard({ days }: { days: ReadonlyArray<{ date: string; count: number }> }) {
  const weekdays = weekdayOrders(days);
  const busiest = busiestWeekday(weekdays);
  const max = Math.max(...weekdays.map((day) => day.count));

  return (
    <section aria-label="Orders by weekday" className="pastel-card flex flex-col p-5">
      <h2 className="mb-3 flex items-center gap-2 text-[15px] font-semibold text-foreground">
        <CalendarDays className="h-4 w-4" aria-hidden />
        {busiest ? `Busiest weekday: ${busiest.name}` : "Orders by weekday"}
      </h2>
      <div className="flex flex-1 flex-col justify-between">
        {weekdays.map((day) => (
          <MeterRow
            key={day.weekday}
            label={day.name}
            value={day.count}
            max={max}
            // Every number as wide as the widest, so the bars share one length.
            shown={<span className="inline-block" style={{ minWidth: `${formatCount(max).length}ch` }}>{formatCount(day.count)}</span>}
            barClassName={cn("bg-[#fcd34d]", busiest && busiest.weekday !== day.weekday && "opacity-45", day.count === 0 && "hidden")}
          />
        ))}
      </div>
    </section>
  );
}
