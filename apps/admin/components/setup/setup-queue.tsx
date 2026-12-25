"use client";

import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatWhen } from "@/lib/format";
import { SETUP_LIST_STEPS, type SetupListStep, type SetupQueueRow } from "@/lib/shop-setup";
import { cn } from "@/lib/utils";
import { STEP_WORDS } from "./step-words";

/** The shops still to set up, newest first: a green icon for each thing the shop has. */
export function SetupQueue({ rows, now, picked, onPick }: { rows: SetupQueueRow[]; now: Date; picked: string | null; onPick: (shopId: string) => void }) {
  const t = useT();
  const title = t("Shops to set up", "متاجر للتجهيز");
  return (
    <section aria-label={title} className="pastel-card flex min-w-0 flex-col overflow-hidden p-0">
      <header className="flex items-center justify-between gap-2 border-b border-[var(--card-border)] px-5 py-3.5">
        <h2 className="text-[15px] font-semibold text-foreground">{title}</h2>
        <span className="text-[13px] font-semibold tabular-nums text-foreground/65">{rows.length}</span>
      </header>
      <ul className="grid max-h-[calc(100dvh-220px)] grid-cols-1 gap-1 overflow-y-auto p-2 max-lg:max-h-[264px]">
        {rows.map((row) => (
          <QueueRow key={row.track.tenant_id} row={row} now={now} on={row.track.tenant_id === picked} onPick={onPick} />
        ))}
      </ul>
    </section>
  );
}

function QueueRow({ row, now, on, onPick }: { row: SetupQueueRow; now: Date; on: boolean; onPick: (shopId: string) => void }) {
  const t = useT();
  const lang = useConsoleLang();
  const { track, left } = row;
  const name = track.name ?? `#${track.display_id}`;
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
        <span className="flex min-w-0 items-baseline justify-between gap-3">
          <span className="truncate text-[14px] font-semibold" title={name}>{name}</span>
          <span className="shrink-0 text-[13px] opacity-70">{formatWhen(track.created_at, now, lang)}</span>
        </span>
        <span className="flex items-center justify-between gap-3">
          <span className="flex gap-1.5">
            {SETUP_LIST_STEPS.map((step) => (
              <StepMark key={step} step={step} done={!left.includes(step)} on={on} />
            ))}
          </span>
          <span className="shrink-0 text-[13px] opacity-70">{t(`${left.length} left`, `باقي ${left.length}`)}</span>
        </span>
      </button>
    </li>
  );
}

function StepMark({ step, done, on }: { step: SetupListStep; done: boolean; on: boolean }) {
  const t = useT();
  const { icon: Icon, thing } = STEP_WORDS[step];
  const words = done ? t(`${thing.en}: there`, `${thing.ar}: موجود`) : t(`${thing.en}: not yet`, `${thing.ar}: بعد`);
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
