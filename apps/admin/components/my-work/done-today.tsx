"use client";

import { Check } from "lucide-react";
import { TONE } from "@/components/shared/kit";
import { useConsoleLang, useT, type ConsoleLang } from "@/lib/console-lang";
import { formatWhen } from "@/lib/format";
import type { MyWork, MyWorkDone } from "@/lib/my-work";
import { doneSteps } from "@/lib/my-work-list";
import { staffActionText } from "@/lib/staff-actions";
import { ownStepTextAr, staffStepTextAr } from "@/lib/staff-step-words-ar";
import { cn } from "@/lib/utils";
import { TickBox } from "./tick-box";

/** One width for every tick, so the words beside them start on one line. */
const TICK_SLOT = "-mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center";

/** "رديت على محادثة" to the person themselves, "رد على محادثة" about somebody else. */
function stepWords(step: MyWorkDone, own: boolean, lang: ConsoleLang): string {
  if (lang === "en") return staffActionText(step.action, step.details);
  return own ? ownStepTextAr(step.action, step.details) : staffStepTextAr(step.action, step.details);
}

/**
 * What the person finished today, in one list: the tasks they ticked, which can
 * be put back, then their latest steps. The count is the day's, as on the band.
 */
export function DoneToday({
  work,
  now,
  own,
  onTickTask,
  tickingTaskId,
}: {
  work: MyWork;
  now: Date;
  /** The page is the reader's own, not a colleague's. */
  own: boolean;
  onTickTask?: (taskId: string, done: boolean) => void;
  tickingTaskId: string | null;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const tasks = work.tasks.done;
  const steps = doneSteps(work);
  return (
    <section aria-label={t("Done today", "خلصت اليوم")} className="pastel-card p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[15px] font-semibold text-foreground">{t("Done today", "خلصت اليوم")}</h2>
        <span className="text-[13px] tabular-nums text-foreground/70">{work.done.count}</span>
      </div>
      {tasks.length === 0 && steps.length === 0 ? (
        <p className="text-[13px] text-foreground/70">
          {t("Tasks you tick, your calls, replies and checks line up here.", "الشغلات اللي تأشرها واتصالاتك وردودك وفحوصاتك تتصف هنا.")}
        </p>
      ) : (
        <ol className="grid grid-cols-1 gap-2.5">
          {tasks.map((task) => (
            <li key={task.id} className="flex items-start gap-2.5">
              {/* The button is larger than its slot, for the thumb: the tick itself stands in the middle, in line with those below. */}
              <span className={TICK_SLOT}>
                <TickBox done busy={task.id === tickingTaskId} onTick={onTickTask && (() => onTickTask(task.id, false))} />
              </span>
              <div className="min-w-0 text-[13px]">
                <p className="truncate text-foreground/70 line-through" title={task.title}>
                  {task.title}
                </p>
                <p className="name-dir tabular-nums text-foreground/70">
                  {t(`From ${task.from_name} · ${formatWhen(task.done_at ?? now, now, lang)}`, `من ${task.from_name} · ${formatWhen(task.done_at ?? now, now, lang)}`)}
                </p>
              </div>
            </li>
          ))}
          {steps.map((step, i) => {
            const words = stepWords(step, own, lang);
            return (
              <li key={`${step.at}-${i}`} className="flex items-start gap-2.5">
                <span className={TICK_SLOT}>
                  <span className={cn("flex h-5 w-5 items-center justify-center rounded-full", TONE.green.soft)}>
                    <Check className="h-3 w-3" aria-hidden="true" />
                  </span>
                </span>
                <div className="min-w-0 text-[13px]">
                  <p className="truncate text-foreground" title={words}>
                    {words}
                  </p>
                  <div className="flex min-w-0 items-baseline gap-1.5 text-foreground/70">
                    {step.business_name && (
                      <>
                        <span className="name-dir min-w-0 truncate" title={step.business_name}>
                          {step.business_name}
                        </span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span className="name-dir shrink-0 tabular-nums">{formatWhen(step.at, now, lang)}</span>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
