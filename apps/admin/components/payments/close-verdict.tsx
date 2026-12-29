"use client";

import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { dayName, formatIQD, formatSignedIQD } from "@/lib/format";
import { CLOSE_APP_NAME, closeState, gapsOf, verdictWords, type CloseApp, type DayClose } from "@/lib/money-close";

/**
 * The dark side of the closing card: how the day stands, which figure is
 * still missing, then whether it matches, in one word and one line, with the
 * two sums it comes from, over what is left to do (`children`, which fills the
 * height that is left). It ends level with the two apps beside it, also when a
 * short list of receipts opens there; a long list does not stretch it.
 */
export function CloseVerdict({
  day,
  said,
  early,
  running = false,
  children,
}: {
  day: DayClose;
  /** What each app says, null while it is not typed. */
  said: Record<CloseApp, number | null>;
  early: boolean;
  /** The day is not over yet: said first, before anybody types. */
  running?: boolean;
  children: ReactNode;
}) {
  const t = useT();
  const { head, line, tone } = useVerdict(day, said, { early, running });
  return (
    <div className="@xl:col-span-2 @4xl:col-span-1">
      <div className="flex min-h-[min(100%,28rem)] flex-col gap-4 rounded-2xl bg-[#1E1E1E] p-5 text-white dark:ring-1 dark:ring-inset dark:ring-white/10" data-testid="close-verdict">
        <div>
          <p className={cn("flex items-center gap-2 text-[22px] font-semibold tabular-nums", tone === "good" && "text-emerald-300", tone === "off" && "text-amber-300")}>
            {tone === "good" && <Check className="h-5 w-5 shrink-0" strokeWidth={3} aria-hidden />}
            <span className="name-dir">{head}</span>
          </p>
          <p className="name-dir mt-1 text-pretty text-[13px] text-white/75">{line}</p>
          <dl className="mt-4 grid gap-2 border-t border-white/12 pt-4">
            <Sum label={t("Our receipts", "وصولاتنا")} amount={day.ours.qi.in_iqd + day.ours.zain.in_iqd} />
            <Sum label={t("The two apps", "التطبيقين")} amount={said.qi !== null && said.zain !== null ? said.qi + said.zain : null} />
          </dl>
        </div>
        {children}
      </div>
    </div>
  );
}

/** One side of the difference: a dash until it is known. */
function Sum({ label, amount }: { label: string; amount: number | null }) {
  return (
    <div className="flex min-h-6 items-center justify-between gap-3">
      <dt className="text-[13px] text-white/75">{label}</dt>
      <dd className="text-[15px] font-semibold tabular-nums">{amount === null ? <span className="block h-0.5 w-2.5 rounded-full bg-white/40" aria-hidden /> : formatIQD(amount)}</dd>
    </div>
  );
}

function useVerdict(
  day: DayClose,
  said: Record<CloseApp, number | null>,
  { early, running }: { early: boolean; running: boolean },
): { head: string; line: string; tone: "asks" | "good" | "off" } {
  const t = useT();
  const lang = useConsoleLang();
  if (said.qi === null && said.zain === null) {
    const [name, nameAr] = [dayName(day.day), dayName(day.day, "ar")];
    if (running) {
      return {
        tone: "asks",
        head: t(`${name} is not over yet`, `${nameAr} بعده ما خلص`),
        line: t(
          "Best closed tomorrow morning. If you close it now, what comes in later shows as a difference.",
          "الأحسن تسده باجر الصبح. إذا تسده هسه، اللي يدخل بعدين يطلع فرق.",
        ),
      };
    }
    if (closeState(day) === "quiet") {
      return {
        tone: "asks",
        head: t(`No receipts on ${name}`, `ماكو وصولات ${nameAr}`),
        line: t("Nothing to close here, unless an app shows money that came in.", "ماكو شي ينسد، إلا إذا دخلت فلوس بواحد من التطبيقين."),
      };
    }
    return {
      tone: "asks",
      head: t(`${name} is not closed yet`, `${nameAr} بعده ما انسد`),
      line: t("Type both figures and see whether it matches.", "اكتب الرقمين وشوف إذا مطابق."),
    };
  }
  if (said.qi === null || said.zain === null) {
    const left = CLOSE_APP_NAME[said.qi === null ? "qi" : "zain"];
    return {
      tone: "asks",
      head: t(`${left} is left`, `باقي ${left}`),
      line: t(`Type what came into ${left} on this day. Nothing came in: type 0.`, `اكتب شكد دخل بـ ${left} بهذا اليوم. إذا ما دخل شي اكتب 0.`),
    };
  }
  const gaps = gapsOf({ qi: said.qi, zain: said.zain }, day.ours);
  const line = verdictWords(gaps, { early, byHand: day.by_hand_iqd }, lang);
  if (gaps.qi === 0 && gaps.zain === 0) return { tone: "good", head: t("It matches", "مطابق"), line };
  const total = gaps.qi + gaps.zain;
  return { tone: "off", head: total === 0 ? t("The wrong app", "تطبيق غلط") : formatSignedIQD(total), line };
}
