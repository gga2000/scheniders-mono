"use client";

import type { ReactNode } from "react";
import { daysAr, formatCount, formatIQD } from "@/lib/format";
import { stopDay, type ShopStop } from "@/lib/shop-stop";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { cn } from "@/lib/utils";
import { SW_LABEL, SW_VALUE } from "./ui";

/**
 * How the stop day comes about, as a sum staff can read out on a call: the
 * wallet now, less the order fees until the charge, less the plan on its day,
 * and what is short or left.
 */
export function StopBreakdown({ stop, feesOnlyDays }: { stop: Exclude<ShopStop, { kind: "none" }>; feesOnlyDays: number | null }) {
  const t = useT();
  const lang = useConsoleLang();
  const day = stopDay(stop, lang);
  const days = lang === "ar" ? daysAr(stop.daysUntil) : `${stop.daysUntil} ${stop.daysUntil === 1 ? "day" : "days"}`;
  // Renewal off or a pause: the plan is not taken that day, whatever the wallet holds.
  const off = stop.kind === "stops" && stop.reason !== "short";
  const paused = off && stop.reason === "paused";
  const pace = stop.dailyFees;
  const feesNote = stop.onTrial
    ? t("none during the trial", "ماكو بالتجربة")
    : pace === null
      ? t("too early to know", "بعد وكت")
      : `${formatCount(pace)} × ${days}`;
  return (
    <div className="mt-2.5" data-testid="stop-breakdown">
      <Row label={t("Wallet now", "المحفظة هسه")} value={formatIQD(stop.walletNow)} />
      <Row
        label={t("Fees until then", "رسوم الطلبات لوقتها")}
        note={feesNote}
        value={pace === null ? t("Not counted", "ما انحسبت") : minus(stop.feesUntil)}
      />
      <Row
        label={t(`Plan on ${day}`, `الباقة يوم ${day}`)}
        note={paused ? t("shop is paused, not taken", "المتجر متوقف مؤقتاً، ما تنسحب") : off ? t("renewal is off, not taken", "التجديد مطفي، ما تنسحب") : undefined}
        value={off ? formatIQD(0) : minus(stop.charge)}
      />
      <div className="mt-1 border-t border-[var(--card-border)] pt-1">
        {stop.kind === "covers" ? (
          <Row strong label={t("Left after it", "يبقى بعدها")} value={formatIQD(stop.left)} />
        ) : off ? (
          <Row strong warn label={t(`Stops ${day}`, `يوكف ${day}`)} value={paused ? t("Paused, not charged", "متوقف مؤقتاً") : t("Renewal is off", "التجديد مطفي")} />
        ) : (
          <Row strong warn label={t(`Stops ${day}, short by`, `يوكف ${day}، ناقصه`)} value={formatIQD(stop.short)} />
        )}
      </div>
      {feesOnlyDays !== null && (
        <p className="mt-1 text-[13px] text-foreground/70">
          {t(
            `Order fees alone would empty it in ${formatCount(feesOnlyDays)} ${feesOnlyDays === 1 ? "day" : "days"}.`,
            `رسوم الطلبات وحدها تخلصها بـ ${daysAr(feesOnlyDays)}.`,
          )}
        </p>
      )}
    </div>
  );
}

/** "-1,200 IQD": taken from the wallet; a plain 0 when nothing is. */
function minus(amount: number): string {
  return amount > 0 ? `-${formatIQD(amount)}` : formatIQD(0);
}

function Row({ label, note, value, strong, warn }: { label: string; note?: string; value: ReactNode; strong?: boolean; warn?: boolean }) {
  return (
    <div className="flex min-h-7 flex-wrap items-baseline justify-between gap-x-3">
      <span className={cn(SW_LABEL, strong && "font-semibold text-foreground")}>
        {label}
        {note && <span className="text-foreground/70"> · {note}</span>}
      </span>
      <span className={cn(SW_VALUE, "ml-auto", warn && "text-[var(--ink-amber)]")}>{value}</span>
    </div>
  );
}
