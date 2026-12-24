"use client";

import { useState } from "react";
import { Flag, Pencil } from "lucide-react";
import { CountUp } from "@/components/shared/kit";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { countAr, daysAr, SHOPS_AR, formatCount, formatDateKey } from "@/lib/format";
import { goalMath, latestGoalDay, type Goal } from "@/lib/grow";
import { dayOf } from "@/lib/baghdad-day";
import { cn } from "@/lib/utils";
import { InkButton, QuietButton } from "@/components/plans/plan-buttons";

/**
 * The paying-shops goal as one dark bar (build plan idea 22, screen 8):
 * "Goal: 50 paying shops by 1 Feb · 12 of 50 · 47 days left · need 6 a
 * week". The Dashboard shows it thin (`thin`), the Grow page full with the
 * pencil to change it.
 */
export function GoalBar({
  goal,
  payingNow,
  paying4wAgo,
  nowMs,
  thin = false,
  onSave,
  startEditing = false,
  onCancelEdit,
}: {
  goal: Goal;
  payingNow: number;
  paying4wAgo: number;
  nowMs: number;
  thin?: boolean;
  /** Present for Ali on the Grow page: the pencil opens the editor. Resolves to a refusal in words, or null. */
  onSave?: (goal: Goal) => Promise<string | null>;
  /** Opens in the editor (first goal). */
  startEditing?: boolean;
  onCancelEdit?: () => void;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const [editing, setEditing] = useState(startEditing);
  const math = goalMath(goal, payingNow, paying4wAgo, nowMs);
  const day = formatDateKey(goal.by, false, lang);

  const stateWords =
    math.state === "reached"
      ? t("Reached", "وصلنا")
      : math.state === "past"
        ? t("Day passed", "فات اليوم")
        : math.state === "on_pace"
          ? t("On pace", "ماشين صح")
          : t("Behind", "متأخرين");
  const stateTone =
    math.state === "reached" || math.state === "on_pace" ? "bg-[#EFFF00] text-[#1E1E1E]" : "bg-white/12 text-white";

  if (editing && onSave) {
    return <GoalEditor goal={goal} nowMs={nowMs} onCancel={() => {
          setEditing(false);
          onCancelEdit?.();
        }} onSave={onSave} onDone={() => setEditing(false)} />;
  }

  return (
    <section
      aria-label={t("Paying shops goal", "هدف المتاجر الدافعة")}
      className={cn("rounded-[22px] bg-[#1E1E1E] text-white", thin ? "px-5 py-3" : "px-6 py-5")}
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <span className="flex items-center gap-2 text-[13px] font-semibold text-white/70">
          <Flag className="h-4 w-4 text-[#EFFF00]" aria-hidden />
          <span className="name-dir">{t(`Goal: ${formatCount(goal.target)} paying shops by ${day}`, `الهدف: ${countAr(goal.target, SHOPS_AR)} تدفع لحد ${day}`)}</span>
        </span>
        <span className={cn("name-dir", "font-bold tabular-nums", thin ? "text-[18px]" : "text-[26px]")}>
          <CountUp value={math.now} format={formatCount} />
          <span className="text-white/70">{t(` of ${formatCount(goal.target)}`, ` من ${formatCount(goal.target)}`)}</span>
        </span>
        <span className="name-dir text-[13px] text-white/70">
          {math.daysLeft >= 0
            ? t(`${math.daysLeft} ${math.daysLeft === 1 ? "day" : "days"} left`, `باقي ${daysAr(math.daysLeft)}`)
            : t(`${-math.daysLeft} ${math.daysLeft === -1 ? "day" : "days"} past`, `فات ${daysAr(-math.daysLeft)}`)}
          {math.left > 0 && math.daysLeft >= 0 && (
            <>
              {" · "}
              <span className="font-semibold text-white">{t(`need ${math.needPerWeek} a week`, `نحتاج ${math.needPerWeek} بالأسبوع`)}</span>
            </>
          )}
        </span>
        <span className={cn("rounded-full px-2.5 py-1 text-[13px] font-semibold", stateTone)}>{stateWords}</span>
        {onSave && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold text-white/70 hover:bg-white/10 hover:text-white"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden />
            {t("Change goal", "غير الهدف")}
          </button>
        )}
      </div>
      <div
        className={cn("relative overflow-hidden rounded-full bg-white/12", thin ? "mt-2 h-1.5" : "mt-4 h-2")}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={goal.target}
        aria-valuenow={math.now}
        aria-label={t("Paying shops against the goal", "المتاجر الدافعة مقابل الهدف")}
      >
        <div className="h-full rounded-full bg-[#EFFF00] transition-[width] duration-700 motion-reduce:transition-none" style={{ width: `${Math.max(math.share * 100, math.now > 0 ? 2 : 0)}%` }} />
      </div>
      {!thin && (
        <p className="name-dir mt-3 text-[13px] text-white/70">
          {t(
            `Last 4 weeks: ${math.pacePerWeek >= 0 ? "+" : ""}${math.pacePerWeek.toFixed(1)} paying shops a week.`,
            `آخر 4 أسابيع: ${math.pacePerWeek >= 0 ? "+" : ""}${math.pacePerWeek.toFixed(1)} متجر دافع بالأسبوع.`,
          )}
        </p>
      )}
    </section>
  );
}

function GoalEditor({
  goal,
  nowMs,
  onCancel,
  onSave,
  onDone,
}: {
  goal: Goal;
  nowMs: number;
  onCancel: () => void;
  onSave: (goal: Goal) => Promise<string | null>;
  onDone: () => void;
}) {
  const t = useT();
  const [target, setTarget] = useState(String(goal.target));
  const [by, setBy] = useState(goal.by);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const today = dayOf(nowMs);
  const n = Number(target);
  const targetOk = Number.isInteger(n) && n >= 1 && n <= 100_000;
  const valid = targetOk && by > today && by <= latestGoalDay(nowMs);

  async function save() {
    setBusy(true);
    setRefusal(null);
    try {
      const answer = await onSave({ target: n, by, hidden: goal.hidden });
      if (answer) setRefusal(answer);
      else onDone();
    } catch (error) {
      setRefusal(error instanceof Error ? error.message : t("Could not save.", "ما انحفظ."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label={t("Change the goal", "غير الهدف")} className="rounded-[22px] bg-[#1E1E1E] px-6 py-5 text-white">
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1.5 text-[13px] text-white/70">
          {t("Paying shops", "متاجر تدفع")}
          <input
            type="number"
            inputMode="numeric"
            min={1}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="w-32 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-[16px] font-semibold text-white outline-none focus:border-[#EFFF00]"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-[13px] text-white/70">
          {t("By", "لحد")}
          <input
            type="date"
            min={today}
            max={latestGoalDay(nowMs)}
            value={by}
            onChange={(e) => setBy(e.target.value)}
            className="rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-[15px] text-white outline-none [color-scheme:dark] focus:border-[#EFFF00]"
          />
        </label>
        <div className="ml-auto flex items-center gap-2">
          <QuietButton onClick={onCancel} className="border-white/20 bg-transparent text-white/80 hover:bg-white/10 hover:text-white">
            {t("Cancel", "إلغاء")}
          </QuietButton>
          <InkButton disabled={!valid || busy} onClick={() => void save()} className="bg-[#EFFF00] text-[#1E1E1E] hover:bg-[#f4ff4d] dark:bg-[#EFFF00] dark:text-[#1E1E1E]">
            {t("Save goal", "احفظ الهدف")}
          </InkButton>
        </div>
      </div>
      {!valid && (
        <p className="mt-3 text-[13px] text-white/75">
          {!targetOk
            ? t("Write how many paying shops, from 1 to 100,000.", "اكتب كم متجر يدفع، من 1 لـ 100,000.")
            : by > latestGoalDay(nowMs)
              ? t(`Pick a date up to ${formatDateKey(latestGoalDay(nowMs))}.`, `اختار تاريخ لحد ${formatDateKey(latestGoalDay(nowMs), true, "ar")}.`)
              : t("Pick a date after today.", "اختار تاريخ بعد اليوم.")}
        </p>
      )}
      {refusal && (
        <p className="name-dir mt-3 text-[13px] text-rose-300">
          {refusal}
        </p>
      )}
    </section>
  );
}

/** No goal yet: one line and a button that starts the editor from a suggestion. */
export function NoGoal({ onSet }: { onSet: () => void }) {
  const t = useT();
  return (
    <section className="flex flex-wrap items-center gap-4 rounded-[22px] bg-[#1E1E1E] px-6 py-5 text-white">
      <Flag className="h-5 w-5 text-[#EFFF00]" aria-hidden />
      <p className="name-dir text-[15px] font-semibold">
        {t("No goal yet. Pick how many paying shops, and by when.", "ماكو هدف بعد. اختار كم متجر يدفع، ولحد يمته.")}
      </p>
      <InkButton onClick={onSet} className="ml-auto bg-[#EFFF00] text-[#1E1E1E] hover:bg-[#f4ff4d] dark:bg-[#EFFF00] dark:text-[#1E1E1E]">
        {t("Set a goal", "حط هدف")}
      </InkButton>
    </section>
  );
}
