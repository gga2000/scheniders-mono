"use client";

import { useId, useState } from "react";
import { Loader2, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/console-lang";
import { dayName, formatCount } from "@/lib/format";
import { CLOSE_APP_NAME, CLOSE_APPS, CLOSE_NOTE_MAX, otherApp, type CloseApp, type DayClose, type DayReceipt, type SaveClose } from "@/lib/money-close";
import { typedAmount } from "@/lib/read-amount";
import { MoneyInput } from "@/components/shared/money-input";
import { CLOSE_AMOUNT, CLOSE_LABEL, CLOSE_LINE, CloseAppCard } from "./close-app-card";
import { CloseUnchecked } from "./close-unchecked";
import { CloseVerdict } from "./close-verdict";

/** What to do, over the two boxes: a line of its own at every width. */
const HOW_TO = "name-dir text-pretty text-[13px] text-foreground/75 @xl:col-span-2 @4xl:col-span-3";

/** An open day, or one being corrected: type what each app says, and see at once whether it matches. */
export function CloseDayForm({
  day,
  receipts,
  running,
  saving,
  onSave,
  onBack,
}: {
  day: DayClose;
  receipts: DayReceipt[];
  /** The day is not over yet: closing it is the smaller choice. */
  running: boolean;
  saving: boolean;
  onSave: (body: SaveClose) => void;
  /** Correcting a closed day: leave it as it was. */
  onBack?: () => void;
}) {
  const t = useT();
  const hint = useId();
  const [typed, setTyped] = useState<Record<CloseApp, string>>({
    qi: day.close ? formatCount(day.close.qi_iqd) : "",
    zain: day.close ? formatCount(day.close.zain_iqd) : "",
  });
  const [note, setNote] = useState(day.close?.note ?? "");
  const said = { qi: typedAmount(typed.qi), zain: typedAmount(typed.zain) };
  const both = said.qi !== null && said.zain !== null ? { qi: said.qi, zain: said.zain } : null;
  const gapOf = (app: CloseApp) => {
    const amount = said[app];
    return amount === null ? null : amount - day.ours[app].in_iqd;
  };
  const differs = CLOSE_APPS.some((app) => gapOf(app));
  const missing =
    said.qi === null && said.zain === null
      ? t("Type both figures first", "اكتب الرقمين أول")
      : t(`Type ${CLOSE_APP_NAME[said.qi === null ? "qi" : "zain"]} first`, `اكتب رقم ${CLOSE_APP_NAME[said.qi === null ? "qi" : "zain"]} أول`);
  const [name, nameAr] = [dayName(day.day), dayName(day.day, "ar")];
  const close = running ? t(`Close ${name} before it ends`, `سد ${nameAr} قبل ما يخلص`) : t(`Close ${name}`, `سد ${nameAr}`);

  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        if (both && !saving) onSave({ day: day.day, qi_iqd: both.qi, zain_iqd: both.zain, note: note.trim() || null });
      }}
    >
      {/* On a phone the dark card, which says that the day still runs, stands under both boxes: there it is said here as well. */}
      {running && (
        <p className={cn(HOW_TO, "@xl:hidden")}>
          {t(
            `${name} is not over yet, so it is best closed tomorrow morning. To close it now, open each app, add up what came in, and type it. Nothing came in: type 0.`,
            `${nameAr} بعده ما خلص، فالأحسن تسده باجر الصبح. إذا تسده هسه، افتح كل تطبيق، اجمع اللي دخل، واكتبه. إذا ما دخل شي اكتب 0.`,
          )}
        </p>
      )}
      <p className={cn(HOW_TO, running && "hidden @xl:block")}>
        {t("Open each app, add up what came in on this day, and type it. Nothing came in: type 0.", "افتح كل تطبيق، اجمع اللي دخل بهذا اليوم، واكتبه. إذا ما دخل شي اكتب 0.")}
      </p>
      {CLOSE_APPS.map((app) => {
        const amount = said[app];
        const wrong = typed[app].trim() !== "" && amount === null;
        return (
          <CloseAppCard
            key={app}
            app={app}
            day={day}
            receipts={receipts}
            gap={gapOf(app)}
            otherGap={gapOf(otherApp(app))}
            early={false}
            closing
            problem={wrong ? { id: `${hint}-${app}`, words: t("Digits only, such as 25,000.", "أرقام بس، مثل 25,000.") } : null}
          >
            {/* The whole line is the box, so what is typed stands under our own figure. */}
            <label
              className={cn(
                CLOSE_LINE,
                "cursor-text rounded-xl ring-1 ring-inset transition-shadow focus-within:ring-2",
                wrong ? "ring-[var(--ink-red)]" : "ring-foreground/25 focus-within:ring-foreground",
              )}
            >
              <span className={CLOSE_LABEL}>{t("The app says", "التطبيق يكول")}</span>
              <span className={cn(CLOSE_AMOUNT, "flex min-w-0 flex-1 items-baseline gap-[0.26em]")}>
                <MoneyInput
                  value={typed[app]}
                  onChange={(value) => setTyped((was) => ({ ...was, [app]: value }))}
                  placeholder={t("Type the amount", "اكتب المبلغ")}
                  aria-label={t(`${CLOSE_APP_NAME[app]}: what the app says, in IQD`, `${CLOSE_APP_NAME[app]}: شكد يكول التطبيق، بالدينار`)}
                  aria-invalid={wrong}
                  aria-describedby={wrong ? `${hint}-${app}` : undefined}
                  className="text-right placeholder:text-[14px] placeholder:font-normal placeholder:text-foreground/60"
                />
                <span className={cn(amount === null && "text-[14px] font-normal text-foreground/60")}>IQD</span>
              </span>
            </label>
          </CloseAppCard>
        );
      })}
      <CloseVerdict day={day} said={said} early={false} running={running}>
        <div className="flex flex-1 flex-col gap-2">
          <CloseUnchecked receipts={receipts} />
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={CLOSE_NOTE_MAX}
            rows={2}
            placeholder={differs ? t("Why is there a difference? (optional)", "شنو سبب الفرق؟ (اختياري)") : t("Note (optional)", "ملاحظة (اختياري)")}
            aria-label={t("Note", "ملاحظة")}
            className="w-full flex-1 resize-none rounded-xl border border-white/25 bg-transparent! px-3 py-2 text-left text-[14px] leading-snug text-white outline-none transition-colors [unicode-bidi:plaintext] placeholder:text-[#C4C4C4] focus:border-white/60"
          />
          <div className="flex gap-2">
            {onBack && (
              <button type="button" onClick={onBack} className="h-11 rounded-xl px-4 text-[14px] font-semibold text-white/80 hover:bg-white/10 hover:text-white">
                {t("Back", "رجوع")}
              </button>
            )}
            <button
              type="submit"
              disabled={!both || saving}
              aria-busy={saving}
              className={cn(
                "inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-[14px] font-semibold transition-colors disabled:cursor-not-allowed disabled:not-aria-busy:bg-white/10 disabled:not-aria-busy:text-[#C4C4C4]",
                running ? "text-white ring-1 ring-inset ring-white/40 hover:bg-white/10 disabled:not-aria-busy:ring-0" : "bg-white text-[#1E1E1E] hover:bg-white/90",
              )}
            >
              {saving && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />}
              {both && !saving && <Lock className="h-4 w-4" aria-hidden />}
              <span className="name-dir">{!both ? missing : day.close ? t("Save the new numbers", "احفظ الأرقام الجديدة") : close}</span>
            </button>
          </div>
        </div>
      </CloseVerdict>
    </form>
  );
}
