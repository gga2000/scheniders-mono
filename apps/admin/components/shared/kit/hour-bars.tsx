import { cn } from "@/lib/utils";

/**
 * A day as 24 small bars, one per Baghdad hour: the hour now is green, the
 * hours still to come are faint. Used inside the dark band (light bars) or
 * on a white card (dark bars).
 */
export function HourBars({
  values,
  currentHour,
  onDark = false,
  height = 52,
  hours = false,
  summary,
}: {
  values: number[];
  currentHour: number;
  onDark?: boolean;
  height?: number;
  /** Writes midnight, noon and the last hour under the bars. */
  hours?: boolean;
  summary: string;
}) {
  const max = Math.max(1, ...values);
  const bars = (
    <div role="img" aria-label={summary} className="flex items-end gap-[3px]" style={{ height }}>
      {values.map((value, hour) => (
        <span
          key={hour}
          title={`${String(hour).padStart(2, "0")}:00: ${value}`}
          className={cn(
            "flex-1 rounded-t-[3px]",
            hour === currentHour ? "bg-emerald-400" : onDark ? "bg-white/35" : "bg-foreground/70",
            hour > currentHour && "opacity-30",
          )}
          style={{ height: `${Math.max(4, (value / max) * height)}px` }}
        />
      ))}
    </div>
  );
  if (!hours) return bars;
  return (
    <div>
      {bars}
      {/* 24 columns as above, so each hour stands under its own bar. */}
      <div className={cn("mt-1 grid grid-cols-[repeat(24,minmax(0,1fr))] gap-[3px] text-xs leading-none tabular-nums", onDark ? "text-white/60" : "text-foreground/70")} aria-hidden="true">
        <span className="col-span-4">00</span>
        <span className="col-span-4 col-start-[12]">12</span>
        <span className="col-span-4 col-start-[21] text-end">23</span>
      </div>
    </div>
  );
}
