import type { ConsoleLang } from "@/lib/console-lang";
import { cn } from "@/lib/utils";

/** What one slot of a strip was: fine, needed a look, broken, not watched (a super admin's choice), or not checked. */
export type SlotState = "ok" | "warn" | "down" | "off" | "none";

const SLOT: Record<SlotState, string> = {
  ok: "bg-emerald-300 dark:bg-emerald-400/60",
  warn: "bg-amber-400 dark:bg-amber-300",
  down: "bg-red-500 dark:bg-red-400",
  off: "bg-[#e0d3bd] dark:bg-foreground/20",
  // No bar where nothing was checked, only its foot: two greys side by side read as one.
  none: "h-1 self-end bg-foreground/25",
};

const WORD: Record<ConsoleLang, Record<SlotState, string>> = {
  en: { ok: "running", warn: "needed a look", down: "not working", off: "not watched", none: "not checked" },
  ar: { ok: "شغال", warn: "احتاج نظرة", down: "واكف", off: "ما نراقبه", none: "ما انفحص" },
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
export function SlotStrip({ slots, summary, lang = "en", className }: { slots: Slot[]; summary: string; lang?: ConsoleLang; className?: string }) {
  return (
    <div role="img" aria-label={summary} className={cn("flex h-7 min-w-0 items-stretch", slots.length > 48 ? "gap-px" : "gap-[2px]", className)}>
      {slots.map((slot, i) => (
        <span key={i} title={`${slot.label}: ${WORD[lang][slot.state]}`} className={cn("min-w-px flex-1 rounded-[2px]", SLOT[slot.state])} />
      ))}
    </div>
  );
}

const LEGEND: readonly SlotState[] = ["ok", "warn", "down", "off", "none"];

/** What each colour of a strip says, beside a small bar of it: true in light and dark. */
export function SlotLegend({ lang = "en" }: { lang?: ConsoleLang }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-foreground/70">
      {LEGEND.map((state) => (
        <li key={state} className="inline-flex items-center gap-1.5">
          <span className="flex h-3.5 w-1.5 shrink-0" aria-hidden="true">
            <span className={cn("w-full rounded-[2px]", SLOT[state])} />
          </span>
          <span className="first-letter:uppercase">{WORD[lang][state]}</span>
        </li>
      ))}
    </ul>
  );
}
