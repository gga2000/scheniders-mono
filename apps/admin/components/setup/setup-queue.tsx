"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { LiveDot } from "@/components/shared/kit";
import { ScrollBox } from "@/components/shared/kit/scroll-box";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatAgo } from "@/lib/format";
import { SETUP_STEPS, type SetupQueueRow, type SetupStepKey } from "@/lib/shop-setup";
import { cn } from "@/lib/utils";
import { STEP_WORDS } from "./step-words";

/**
 * The shops still to set up, newest first: one icon for each of the desk's five
 * steps, green once the shop has it, and who is on the phone with it. Where the list stands over the open shop
 * (a phone) it is folded to its heading, so the shop comes first.
 */
export function SetupQueue({ rows, now, picked, onPick }: { rows: SetupQueueRow[]; now: Date; picked: string | null; onPick: (shopId: string) => void }) {
  const t = useT();
  const [unfolded, setUnfolded] = useState(false);
  const title = t("Shops to set up", "متاجر للتجهيز");
  const heading = (
    <h2 className="flex min-w-0 items-baseline gap-2">
      <span className="truncate text-[15px] font-semibold text-foreground" title={title}>{title}</span>
      <span className="shrink-0 text-[13px] font-semibold tabular-nums text-foreground/65">{rows.length}</span>
    </h2>
  );
  return (
    <section aria-label={title} className="pastel-card flex min-w-0 flex-col overflow-hidden p-0">
      <header className="flex items-baseline justify-between gap-2 border-b border-[var(--card-border)] px-5 py-3.5 max-lg:hidden">
        {heading}
        {rows.length > 1 && <span className="shrink-0 text-[13px] text-foreground/65">{t("Newest first", "الأجدد أول")}</span>}
      </header>
      <button
        type="button"
        aria-expanded={unfolded}
        onClick={() => setUnfolded(!unfolded)}
        className="flex min-h-12 w-full items-center justify-between gap-2 px-5 text-start lg:hidden"
      >
        {heading}
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-foreground/65 transition-transform", unfolded && "rotate-180")} aria-hidden="true" />
      </button>
      <div className={cn("max-lg:border-t max-lg:border-[var(--card-border)]", !unfolded && "max-lg:hidden")}>
        <ScrollBox className="max-h-[calc(100dvh-220px)] max-lg:max-h-[264px]">
          <ul className="grid grid-cols-1 gap-1 p-2">
            {rows.map((row) => (
              <QueueRow
                key={row.track.tenant_id}
                row={row}
                now={now}
                on={row.track.tenant_id === picked}
                onPick={(shopId) => {
                  setUnfolded(false);
                  onPick(shopId);
                }}
              />
            ))}
          </ul>
        </ScrollBox>
      </div>
    </section>
  );
}

function QueueRow({ row, now, on, onPick }: { row: SetupQueueRow; now: Date; on: boolean; onPick: (shopId: string) => void }) {
  const t = useT();
  const lang = useConsoleLang();
  const { track, left } = row;
  const name = track.name ?? `#${track.display_id}`;
  const onCall = track.setup_call_by && t(`On call: ${track.setup_call_by}`, `على الخط: ${track.setup_call_by}`);
  return (
    <li>
      <button
        type="button"
        onClick={() => onPick(track.tenant_id)}
        aria-current={on ? "true" : undefined}
        className={cn(
          "grid w-full grid-cols-1 gap-2 rounded-xl px-3 py-2.5 text-start transition-colors",
          on ? "bg-[#1E1E1E] text-white dark:bg-white dark:text-[#1E1E1E]" : "text-foreground hover:bg-foreground/5",
        )}
      >
        <span className="truncate text-[14px] font-semibold" title={name}>{name}</span>
        <span className="flex items-center justify-between gap-3">
          <span className="flex gap-1.5">
            {SETUP_STEPS.map((step) => (
              <StepMark key={step} step={step} done={!left.includes(step)} on={on} />
            ))}
          </span>
          {/* Somebody is on the phone with it: nobody else should ring it now. */}
          {onCall ? (
            <span className="flex min-w-0 items-center gap-1.5 text-[13px] font-semibold">
              <LiveDot />
              <span className="name-dir truncate" title={onCall}>{onCall}</span>
            </span>
          ) : (
            <span className="shrink-0 text-[13px] opacity-70">{formatAgo(track.created_at, now, lang)}</span>
          )}
        </span>
      </button>
    </li>
  );
}

function StepMark({ step, done, on }: { step: SetupStepKey; done: boolean; on: boolean }) {
  const t = useT();
  const { icon: Icon, yes, no } = STEP_WORDS[step];
  const words = done ? t(yes.en, yes.ar) : t(no.en, no.ar);
  return (
    <span
      title={words}
      className={cn(
        "flex h-6 w-6 items-center justify-center rounded-md",
        done && (on ? "bg-white/15 text-[#7fe0a6] dark:bg-emerald-100 dark:text-emerald-800" : "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300"),
        !done && (on ? "bg-white/10 text-white/60 dark:bg-black/5 dark:text-black/55" : "bg-foreground/5 text-foreground/55"),
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span className="sr-only">{words}</span>
    </span>
  );
}
