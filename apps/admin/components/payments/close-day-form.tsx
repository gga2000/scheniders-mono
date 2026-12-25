"use client";

import { useId, useState } from "react";
import { Loader2, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/console-lang";
import { formatCount } from "@/lib/format";
import { CLOSE_APP_NAME, CLOSE_APPS, CLOSE_NOTE_MAX, gapsOf, otherApp, type CloseApp, type DayClose, type SaveClose } from "@/lib/money-close";
import { readAmount } from "@/lib/product-import";
import { CLOSE_AMOUNT, CLOSE_LABEL, CLOSE_LINE, CloseAppCard } from "./close-app-card";
import { CloseVerdict } from "./close-verdict";

/** Whole dinars as staff type them ("25,000", "٢٥٠٠٠"); null while it is not an amount. */
function figure(typed: string): number | null {
  const read = readAmount(typed);
  return read.kind === "number" ? read.value : null;
}

/** An open day, or one being corrected: type what each app says, and see at once whether it matches. */
export function CloseDayForm({
  day,
  saving,
  onSave,
  onBack,
}: {
  day: DayClose;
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
  const said = { qi: figure(typed.qi), zain: figure(typed.zain) };
  const both = said.qi !== null && said.zain !== null ? { qi: said.qi, zain: said.zain } : null;
  const gapOf = (app: CloseApp) => {
    const amount = said[app];
    return amount === null ? null : amount - day.ours[app].in_iqd;
  };
  const type = (app: CloseApp, value: string) => setTyped((was) => ({ ...was, [app]: value }));

  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        if (both && !saving) onSave({ day: day.day, qi_iqd: both.qi, zain_iqd: both.zain, note: note.trim() || null });
      }}
    >
      {CLOSE_APPS.map((app) => {
        const amount = said[app];
        const wrong = typed[app].trim() !== "" && amount === null;
        return (
          <CloseAppCard
            key={app}
            app={app}
            ours={day.ours[app]}
            gap={gapOf(app)}
            otherGap={gapOf(otherApp(app))}
            early={false}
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
              <span className={cn(CLOSE_AMOUNT, "flex min-w-0 flex-1 items-center gap-[0.26em]")}>
                <input
                  value={typed[app]}
                  onChange={(event) => type(app, event.target.value)}
                  onBlur={() => amount !== null && type(app, formatCount(amount))}
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="0"
                  aria-label={t(`${CLOSE_APP_NAME[app]}: what the app says, in IQD`, `${CLOSE_APP_NAME[app]}: شكد يكول التطبيق، بالدينار`)}
                  aria-invalid={wrong}
                  aria-describedby={wrong ? `${hint}-${app}` : undefined}
                  className="w-full min-w-0 bg-transparent text-right outline-none placeholder:text-foreground/30"
                />
                <span className={cn(amount === null && "text-foreground/40")}>IQD</span>
              </span>
            </label>
          </CloseAppCard>
        );
      })}
      <CloseVerdict gaps={both && gapsOf(both, day.ours)} early={false}>
        <div className="grid gap-2">
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={CLOSE_NOTE_MAX}
            rows={2}
            placeholder={t("Note (you can leave it empty)", "ملاحظة (تكدر تتركها فارغة)")}
            aria-label={t("Note", "ملاحظة")}
            className="w-full resize-none rounded-xl bg-white/10 px-3 py-2 text-left text-[14px] leading-snug text-white outline-none [unicode-bidi:plaintext] placeholder:text-white/60 focus:bg-white/15 focus:ring-1 focus:ring-white/40"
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
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-white px-4 text-[14px] font-semibold text-[#1E1E1E] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {saving ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden /> : <Lock className="h-4 w-4" aria-hidden />}
              {day.close ? t("Save the correction", "احفظ التصحيح") : t("Close the day", "سد اليوم")}
            </button>
          </div>
        </div>
      </CloseVerdict>
    </form>
  );
}
