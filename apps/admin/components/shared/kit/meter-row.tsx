import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { TONE, type Tone } from "./tone";

/**
 * One line of a ranked list: a name, a bar as long as its share of the
 * biggest, and the number. "Busiest shops today", "where orders go".
 */
export function MeterRow({
  label,
  value,
  max,
  shown,
  tone = "grey",
  barClassName,
  labelTitle,
}: {
  label: ReactNode;
  /** The whole label on hover, when the label is not plain text: a cut label can always be read whole. */
  labelTitle?: string;
  value: number;
  max: number;
  /** The number as written; the value itself when not given. */
  shown?: ReactNode;
  tone?: Tone;
  barClassName?: string;
}) {
  const share = max > 0 ? Math.max(0.02, Math.min(1, value / max)) : 0;
  return (
    <div className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 py-1">
      <div className="min-w-0 truncate text-sm text-foreground" title={labelTitle ?? (typeof label === "string" ? label : undefined)}>
        {label}
      </div>
      <div className="h-2 rounded-full bg-foreground/[0.06]">
        <div
          className={cn("h-2 rounded-full", tone === "grey" ? "bg-foreground/80" : TONE[tone].solid, barClassName)}
          style={{ width: `${share * 100}%` }}
        />
      </div>
      <div className="min-w-[3ch] text-right text-sm font-semibold tabular-nums text-foreground">{shown ?? value}</div>
    </div>
  );
}
