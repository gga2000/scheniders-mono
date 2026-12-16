"use client";

import { cn } from "@/lib/utils";
import { TRIAL_FILTERS, TRIAL_FILTER_LABEL, TRIAL_FILTER_LABEL_AR, type TrialFilter } from "@/lib/trial-pipeline";
import { useConsoleLang, useT } from "@/lib/console-lang";

interface TrialFilterChipsProps {
  value: TrialFilter;
  counts: Record<TrialFilter, number>;
  onChange: (filter: TrialFilter) => void;
}

/**
 * The chips above the Trials list: All, the follow-up groups, and shops
 * nobody has called. A chip with no shop in it cannot be pressed (it would
 * only show an empty list), unless it is the one showing, so staff can see
 * which it is (console audit round 23).
 */
export function TrialFilterChips({ value, counts, onChange }: TrialFilterChipsProps) {
  const t = useT();
  const ar = useConsoleLang() === "ar";
  return (
    <div role="group" aria-label={t("Show shops", "اعرض المتاجر")} className="flex flex-wrap gap-1.5">
      {TRIAL_FILTERS.map((filter) => {
        const selected = filter === value;
        const empty = counts[filter] === 0 && filter !== "all" && !selected;
        return (
          <button
            key={filter}
            type="button"
            aria-pressed={selected}
            disabled={empty}
            onClick={() => onChange(filter)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
              selected
                ? "border-foreground bg-foreground text-background"
                : "border-[var(--card-border)] text-foreground/80 hover:bg-foreground/5 hover:text-foreground",
              empty && "cursor-default opacity-50 hover:bg-transparent hover:text-foreground/80",
            )}
          >
            {(ar ? TRIAL_FILTER_LABEL_AR : TRIAL_FILTER_LABEL)[filter]}
            <span className={cn("tabular-nums", selected ? "text-background/70" : "text-foreground/70")}>{counts[filter]}</span>
          </button>
        );
      })}
    </div>
  );
}
