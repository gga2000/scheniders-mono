"use client";

import { Lock, Pencil } from "lucide-react";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatDayTime, formatIQD } from "@/lib/format";
import { CLOSE_APPS, closedEarly, gapsOf, otherApp, type DayClose, type DayReceipt } from "@/lib/money-close";
import { CLOSE_AMOUNT, CLOSE_LABEL, CLOSE_LINE, CloseAppCard } from "./close-app-card";
import { CloseVerdict } from "./close-verdict";

/** A closed day: the two figures it was closed with, who closed it, and the way to correct it. */
export function CloseDayClosed({
  day,
  close,
  receipts,
  onCorrect,
}: {
  day: DayClose;
  close: NonNullable<DayClose["close"]>;
  receipts: DayReceipt[];
  onCorrect: () => void;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const said = { qi: close.qi_iqd, zain: close.zain_iqd };
  const gaps = gapsOf(said, day.ours);
  const early = closedEarly(day);
  return (
    <>
      {CLOSE_APPS.map((app) => (
        <CloseAppCard key={app} app={app} day={day} receipts={receipts} gap={gaps[app]} otherGap={gaps[otherApp(app)]} early={early}>
          <div className={CLOSE_LINE}>
            <span className={CLOSE_LABEL}>{t("The app says", "التطبيق يكول")}</span>
            <span className={CLOSE_AMOUNT}>{formatIQD(said[app])}</span>
          </div>
        </CloseAppCard>
      ))}
      <CloseVerdict day={day} said={said} early={early}>
        <div className="flex flex-1 flex-col gap-3">
          {close.note && (
            <p className="max-h-40 overflow-y-auto whitespace-pre-line rounded-xl bg-white/10 px-3 py-2 text-left text-[14px] text-white/90 [unicode-bidi:plaintext]">
              {close.note}
            </p>
          )}
          <p className="mt-auto flex items-start gap-1.5 text-[13px] text-white/75">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="name-dir">
              {t(
                `Closed by ${close.closed_by}, ${formatDayTime(close.closed_at)}`,
                `سده ${close.closed_by}، ${formatDayTime(close.closed_at, undefined, lang)}`,
              )}
            </span>
          </p>
          <button
            type="button"
            onClick={onCorrect}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-white/30 px-4 text-[14px] font-semibold text-white transition-colors hover:bg-white/10"
          >
            <Pencil className="h-4 w-4" aria-hidden />
            {t("Change the numbers", "غيّر الأرقام")}
          </button>
        </div>
      </CloseVerdict>
    </>
  );
}
