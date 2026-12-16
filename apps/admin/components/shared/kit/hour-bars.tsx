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
  summary,
}: {
  values: number[];
  currentHour: number;
  onDark?: boolean;
  height?: number;
  summary: string;
}) {
  const max = Math.max(1, ...values);
  return (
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
}
