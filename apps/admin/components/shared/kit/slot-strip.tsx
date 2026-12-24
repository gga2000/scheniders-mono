import { cn } from "@/lib/utils";

/** What one slot of a strip was: fine, needed a look, broken, switched off on purpose, or not checked. */
export type SlotState = "ok" | "warn" | "down" | "off" | "none";

const SLOT: Record<SlotState, string> = {
  ok: "bg-emerald-300 dark:bg-emerald-400/60",
  warn: "bg-amber-400 dark:bg-amber-300",
  down: "bg-red-500 dark:bg-red-400",
  off: "bg-[#e6dccb] dark:bg-foreground/15",
  none: "bg-foreground/[0.07]",
};

const WORD: Record<SlotState, string> = {
  ok: "running",
  warn: "needed a look",
  down: "not working",
  off: "off on purpose",
  none: "not checked",
};

export interface Slot {
  state: SlotState;
  /** What the pointer shows: "10:15 to 10:30". */
  label: string;
}

/**
 * Time drawn as thin bars, oldest left: 96 slots of 15 minutes for a day,
 * 7 for a week. A red run reads at a glance; each bar names its time on
 * hover. Screen readers get one sentence instead of 96 bars.
 */
export function SlotStrip({ slots, summary, className }: { slots: Slot[]; summary: string; className?: string }) {
  return (
    <div role="img" aria-label={summary} className={cn("flex h-7 min-w-0 items-stretch", slots.length > 48 ? "gap-px" : "gap-[2px]", className)}>
      {slots.map((slot, i) => (
        <span key={i} title={`${slot.label}: ${WORD[slot.state]}`} className={cn("min-w-px flex-1 rounded-[2px]", SLOT[slot.state])} />
      ))}
    </div>
  );
}
