"use client";

import { useState } from "react";
import { Segmented } from "@/components/shared/kit";
import { presetOf, presetRange, readLogDay, type DayPreset, type DayRange } from "@/lib/activity-filters";

const OPTIONS: ReadonlyArray<{ value: DayPreset | "picked"; label: string }> = [
  { value: "all", label: "Every day" },
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "week", label: "This week" },
  { value: "picked", label: "Pick days" },
];

/** The Activity log's days, on the Baghdad calendar: a button for the usual ones, two boxes for any others. */
export function DayFilter({ range, today, onChange }: { range: DayRange; today: string; onChange: (range: DayRange) => void }) {
  const [picking, setPicking] = useState(false);
  const preset = presetOf(range, today);
  const shown = picking ? "picked" : preset;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Segmented
        label="Days"
        value={shown}
        options={OPTIONS}
        onChange={(next) => {
          setPicking(next === "picked");
          if (next !== "picked") onChange(presetRange(next, today));
        }}
      />
      {shown === "picked" && <DayBoxes range={range} today={today} onChange={onChange} />}
    </div>
  );
}

const BOX =
  "h-11 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 text-sm font-semibold tabular-nums text-foreground transition-colors hover:border-foreground/30 focus:border-foreground focus:outline-none dark:[color-scheme:dark]";

function DayBoxes({ range, today, onChange }: { range: DayRange; today: string; onChange: (range: DayRange) => void }) {
  // The boxes keep what is typed; only a whole, real day (or an emptied box) filters the log.
  const [draft, setDraft] = useState({ from: range.from ?? "", to: range.to ?? "" });
  const type = (side: "from" | "to", value: string) => {
    const next = { ...draft, [side]: value };
    const day = readLogDay(value);
    if (value !== "" && day === null) return setDraft(next);
    // A first day after the last one moves the other box along, so the range is never empty.
    if (next.from && next.to && next.from > next.to) next[side === "from" ? "to" : "from"] = value;
    setDraft(next);
    onChange({ from: readLogDay(next.from), to: readLogDay(next.to) });
  };
  return (
    <div className="flex items-center gap-2 text-[13px] text-foreground/70">
      <input type="date" aria-label="First day" max={today} value={draft.from} onChange={(e) => type("from", e.target.value)} className={BOX} />
      to
      <input type="date" aria-label="Last day" value={draft.to} onChange={(e) => type("to", e.target.value)} className={BOX} />
    </div>
  );
}
