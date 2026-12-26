"use client";

import { useState } from "react";
import { LockOpen } from "lucide-react";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { addDays } from "@/lib/baghdad-day";
import { formatDateKey, formatWeekday } from "@/lib/format";
import { closeState, type MoneyClose, type SaveClose } from "@/lib/money-close";
import { CloseDayClosed } from "./close-day-closed";
import { CloseDayForm } from "./close-day-form";
import { CloseWeek } from "./close-week";

/** Close the day: the week at the top, then the picked day's two apps beside its verdict. */
export function CloseDayView({
  data,
  onPickDay,
  onSave,
  saving,
}: {
  data: MoneyClose;
  onPickDay: (day: string) => void;
  onSave: (body: SaveClose) => void;
  saving: boolean;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const [editing, setEditing] = useState(false);
  const day = data.days.find((d) => d.day === data.day);
  if (!day) return null;
  const running = day.day === data.today;
  const yesterday = data.days.find((d) => d.day === addDays(data.today, -1));
  return (
    <section className="pastel-card @container grid grid-cols-1 gap-4 p-5" aria-label={t("Close the day", "سد حساب اليوم")} data-testid="close-day">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h3 className="text-[17px] font-semibold text-foreground">{t("Close the day", "سد حساب اليوم")}</h3>
          <p className="text-[13px] text-foreground/70">
            {t(
              `${formatWeekday(day.day)} ${formatDateKey(day.day, false)}, by the date on each receipt`,
              `${formatWeekday(day.day, "ar")} ${formatDateKey(day.day, false, lang)}، حسب التاريخ اللي بالوصل`,
            )}
          </p>
        </div>
        <CloseWeek data={data} onPickDay={onPickDay} />
      </div>
      {running && yesterday && closeState(yesterday) === "open" && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl bg-foreground/[0.04] px-4 py-2.5" data-testid="close-yesterday">
          <p className="flex min-w-0 items-start gap-2 text-[13px] text-foreground/75">
            <LockOpen className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span className="name-dir">{t("Yesterday is not closed yet.", "البارحة بعدها ما انسدت.")}</span>
          </p>
          <button
            type="button"
            onClick={() => onPickDay(yesterday.day)}
            className="inline-flex h-9 items-center rounded-xl bg-[#1E1E1E] px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-white dark:text-[#1E1E1E]"
          >
            {t("Close yesterday", "سد البارحة")}
          </button>
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 @xl:grid-cols-2 @4xl:grid-cols-[1fr_1fr_1.1fr]">
        {day.close && !editing ? (
          <CloseDayClosed day={day} close={day.close} receipts={data.receipts} onCorrect={() => setEditing(true)} />
        ) : (
          <CloseDayForm
            day={day}
            receipts={data.receipts}
            running={running}
            saving={saving}
            onSave={onSave}
            onBack={day.close ? () => setEditing(false) : undefined}
          />
        )}
      </div>
    </section>
  );
}
