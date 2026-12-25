"use client";

import { Target } from "lucide-react";
import { CountUp, INK_BAND } from "@/components/shared/kit";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatCount, formatDayTime } from "@/lib/format";
import { goalMath, type GoalAnswer } from "@/lib/grow";
import type { MyWork } from "@/lib/my-work";
import { dayCounts } from "@/lib/my-work-list";
import { cn } from "@/lib/utils";

const RING = 2 * Math.PI * 22;

/** The dark band on top of My work: the day as a ring, what is late, and the paying-shops goal. */
export function DayBand({ work, now, goal }: { work: MyWork; now: Date; goal: GoalAnswer | null }) {
  const t = useT();
  const { done, open, share } = dayCounts(work);
  const clear = open === 0;
  const late = work.calls.late + work.tasks.open.filter((task) => task.late).length;

  return (
    <section aria-label={t("Your day", "يومك")} className={cn(INK_BAND, "flex flex-wrap items-center gap-x-8 gap-y-4 rounded-[24px] px-5 py-4")}>
      <div className="flex items-center gap-4">
        <div className="relative h-[60px] w-[60px] shrink-0" role="img" aria-label={t(`${done} done, ${open} to go`, `${done} خلصت، ${open} باقي`)}>
          <svg viewBox="0 0 52 52" className="h-full w-full -rotate-90">
            <circle cx="26" cy="26" r="22" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="6" />
            <circle
              cx="26"
              cy="26"
              r="22"
              fill="none"
              stroke="#7fe0a6"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={RING}
              strokeDashoffset={RING * (1 - share)}
              className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-[14px] font-bold tabular-nums">
            <CountUp value={done} format={(n) => String(n)} />
            <span className="text-white/50">/{done + open}</span>
          </span>
        </div>
        <div className="min-w-0">
          <p className="text-[16px] font-semibold leading-snug">
            {clear ? t("All clear today", "اليوم كله خالص") : t(`Today: ${done} done, ${open} to go`, `اليوم: خلصت ${done}، باقي ${open}`)}
          </p>
          <p className={cn("mt-0.5 text-[13px]", late > 0 ? "text-rose-300" : "text-white/65")}>
            {clear
              ? t("Everything on your list is done.", "كل شي بقائمتك خلص.")
              : late > 0
                ? t(`${late} late: start with ${late === 1 ? "that one" : "those"}`, late === 1 ? "وحدة متأخرة، ابدي بيها" : `المتأخرات ${late}، ابدي بيهم`)
                : t("Nothing is late.", "ماكو شي متأخر.")}
          </p>
        </div>
      </div>
      {goal?.goal && <GoalLine goal={goal.goal} answer={goal} now={now} />}
    </section>
  );
}

/** How far the paying-shops goal is, and what it still takes each week. */
function GoalLine({ goal, answer, now }: { goal: NonNullable<GoalAnswer["goal"]>; answer: GoalAnswer; now: Date }) {
  const t = useT();
  const lang = useConsoleLang();
  const math = goalMath(goal, answer.paying_now, answer.paying_4w_ago, now.getTime());
  const day = formatDayTime(`${goal.by}T00:00:00+03:00`, now, lang).split(lang === "ar" ? "،" : ",")[0];
  const good = math.state === "reached" || math.state === "on_pace";
  return (
    <div className="ms-auto flex min-w-[260px] max-w-[420px] flex-1 items-center gap-3">
      <Target className="h-5 w-5 shrink-0 text-white/60" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[13px] text-white/65">{t("Goal: paying shops", "الهدف: متاجر تدفع")}</p>
          <p className="text-[13px] tabular-nums text-white/65">{t(`by ${day}`, `لحد ${day}`)}</p>
        </div>
        <p className="flex items-baseline gap-2 text-[16px] font-semibold tabular-nums">
          <span lang="en">
            {formatCount(math.now)} <span className="text-white/60">/ {formatCount(math.target)}</span>
          </span>
          <span className={cn("name-dir text-[13px] font-medium", good ? "text-[#7fe0a6]" : "text-[#fcd34d]")}>
            {math.state === "reached"
              ? t("Reached", "وصلنا")
              : math.state === "on_pace"
                ? t("On pace", "ماشين صح")
                : math.state === "past"
                  ? t("Day passed", "فات اليوم")
                  : t(`${math.needPerWeek} a week needed`, `نحتاج ${math.needPerWeek} بالأسبوع`)}
          </span>
        </p>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/15">
          <div className="h-full rounded-full bg-[#7fe0a6]" style={{ width: `${Math.round(math.share * 100)}%` }} />
        </div>
      </div>
    </div>
  );
}
