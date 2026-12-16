"use client";

import { CountUp, HeroCell, HeroStrip } from "@/components/shared/kit";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatCount, formatMonth } from "@/lib/format";
import { MIN_FINISHED_FOR_SHARE, paidShare, type TrialNumbers } from "@/lib/trial-numbers";

const count = (n: number) => formatCount(Math.round(n));

/** 8 weeks of trials as pairs of bars: started (light) and paid (green). */
function WeekBars({ weeks }: { weeks: TrialNumbers["weeks"] }) {
  const t = useT();
  const top = Math.max(1, ...weeks.map((w) => w.started));
  const words = weeks.map((w) => `${w.week_start}: ${w.started} / ${w.paid}`).join(", ");
  return (
    <div
      role="img"
      aria-label={t(`Started and paid per week, last 8 weeks: ${words}`, `البدايات والدفع بالأسبوع، آخر 8 أسابيع: ${words}`)}
      className="mt-2 flex h-9 items-end gap-1.5"
    >
      {weeks.map((w) => (
        <span key={w.week_start} className="flex h-full items-end gap-[2px]" title={`${w.week_start} · ${w.started} / ${w.paid}`}>
          <span className="w-[5px] rounded-sm bg-white/25" style={{ height: `${Math.max(6, (w.started / top) * 100)}%` }} />
          <span className="w-[5px] rounded-sm bg-emerald-300" style={{ height: `${w.paid > 0 ? Math.max(6, (w.paid / top) * 100) : 0}%` }} />
        </span>
      ))}
    </div>
  );
}

/** The share as a ring; grey with "too few yet" until enough trials have finished. */
function ShareRing({ share }: { share: number | null }) {
  const filled = share ?? 0;
  return (
    <span
      className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full"
      style={{ background: `conic-gradient(#7fe0a6 0 ${filled}%, rgba(255,255,255,0.14) 0)` }}
      aria-hidden="true"
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#1E1E1E] text-[13px] font-bold tabular-nums">
        {share === null ? "–" : `${share}%`}
      </span>
    </span>
  );
}

/**
 * The Trials page's dark band (idea 2): this month's trials started, paid,
 * still running and lost, then the share of finished trials that paid with
 * 8 weeks of starts and payers under it. The share waits for
 * MIN_FINISHED_FOR_SHARE finished trials: 1 of 2 is not 50%.
 */
export function TrialNumbersHero({ numbers }: { numbers: TrialNumbers }) {
  const t = useT();
  const lang = useConsoleLang();
  const share = paidShare(numbers);
  const finished = numbers.paid + numbers.lost;
  return (
    <HeroStrip label={t("Trial numbers this month", "أرقام التجارب هالشهر")}>
      <HeroCell
        label={t("Started", "بدأوا")}
        value={<CountUp value={numbers.started} format={count} />}
        note={formatMonth(numbers.month, false, lang)}
      />
      <HeroCell
        label={t("Paid", "دفعوا")}
        value={<CountUp value={numbers.paid} format={count} />}
        note={t("became paying shops", "صاروا متاجر تدفع")}
        noteTone={numbers.paid > 0 ? "good" : "plain"}
      />
      <HeroCell
        label={t("Still running", "بعدهم بالتجربة")}
        value={<CountUp value={numbers.running} format={count} />}
        note={
          numbers.ending_in_3_days > 0
            ? t(`${numbers.ending_in_3_days} end within 3 days`, `${numbers.ending_in_3_days} تخلص خلال 3 أيام`)
            : t("none ends within 3 days", "ولا وحدة تخلص خلال 3 أيام")
        }
      />
      <HeroCell
        label={t("Lost", "راحوا")}
        value={<CountUp value={numbers.lost} format={count} />}
        note={
          numbers.lost_no_order > 0
            ? t(`${numbers.lost_no_order} never got an order`, `${numbers.lost_no_order} ما إجاهم ولا طلب`)
            : t("trial ended, not paid", "خلصت التجربة وما دفعوا")
        }
        noteTone={numbers.lost > 0 ? "bad" : "plain"}
      />
      <HeroCell label={t("Trial to paid", "من التجربة للدفع")} wide>
        <div className="mt-1 flex items-center gap-4">
          <ShareRing share={share} />
          <div className="min-w-0">
            <p className="text-[13px] text-white/80">
              {share === null
                ? t(
                    `Too few yet: ${finished} of ${MIN_FINISHED_FOR_SHARE} finished trials`,
                    `بعد قليلة: ${finished} من ${MIN_FINISHED_FOR_SHARE} تجارب خلصت`,
                  )
                : t(`${numbers.paid} paid of ${finished} finished`, `${numbers.paid} دفعوا من ${finished} خلصوا`)}
            </p>
            <WeekBars weeks={numbers.weeks} />
          </div>
        </div>
      </HeroCell>
    </HeroStrip>
  );
}
