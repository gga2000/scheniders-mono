"use client";

import { useId, useState } from "react";
import { ChevronDown, Target } from "lucide-react";
import { MeterRow } from "@/components/shared/kit";
import { SCORE_KEYS } from "@/components/leads/lead-detail-tabs";
import { cn } from "@/lib/utils";
import type { Lead } from "@/types/leads";

/** The lead's score, once on the page: one line that opens what it is made of. */
export function LeadScoreLine({ lead }: { lead: Pick<Lead, "lead_score" | "score_breakdown"> }) {
  const [open, setOpen] = useState(false);
  const parts = useId();
  return (
    <section aria-label="Score" className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)]">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={parts}
        onClick={() => setOpen((was) => !was)}
        className="flex w-full items-center gap-2 rounded-2xl px-5 py-3 text-left text-[13px] transition-colors hover:bg-foreground/[0.03]"
      >
        <Target className="h-4 w-4 text-foreground/70" aria-hidden />
        <span className="font-semibold tabular-nums text-foreground">Score {lead.lead_score}</span>
        <span className="text-foreground/70">of 100</span>
        <span className="ml-auto inline-flex items-center gap-1 font-semibold text-foreground/70">
          {open ? "Hide details" : "Details"}
          <ChevronDown className={cn("h-4 w-4", open && "rotate-180")} aria-hidden />
        </span>
      </button>
      {open && (
        <div id={parts} className="border-t border-[var(--card-border)] px-5 py-3">
          <h2 className="mb-1 text-[13px] font-semibold text-foreground">What the score is made of</h2>
          {SCORE_KEYS.map(({ key, label }) => {
            const value = lead.score_breakdown?.[key] ?? 0;
            // MeterRow keeps a sliver for tiny values; a part worth nothing draws no bar.
            return <MeterRow key={key} label={label} value={value} max={100} barClassName={value === 0 ? "hidden" : undefined} />;
          })}
        </div>
      )}
    </section>
  );
}
