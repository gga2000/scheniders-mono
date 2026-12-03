"use client";

// Express deal poster (`deal_spotlight`): a dated deal drawn as one
// brand-yellow sale poster in place of the price plate and the offer clock
// — the deal's name and its end-date tag, the struck price, the paid price
// at poster size beside a tilted discount sticker, the saving, and an
// espresso strip whose clock counts days, hours, minutes and seconds to the
// merchant's real end date. Ali's concept B «الملصق الأصفر» (2026-12-03).
// It only draws for a real end date: when the clock reaches zero it hands
// back to the plain plate (`onEnd`).

import { memo, useEffect, useState } from "react";
import { cn } from "@scheniders/shared";
import type { LocaleCode } from "@scheniders/shared";
import { formatPercent, formatPrice, formatPriceParts } from "../helpers/format";
import { readsRtl, xs } from "./text";

/** The deal's end as epoch ms, or null when the stored value is no date. */
export function dealEndMs(endsAt: string | undefined): number | null {
  if (!endsAt) return null;
  const ms = Date.parse(endsAt);
  return Number.isFinite(ms) ? ms : null;
}

export interface DealTick {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

/** Whole days, then the hours, minutes and seconds left over. */
export function splitDealCountdown(ms: number): DealTick {
  const s = Math.max(0, Math.floor(ms / 1000));
  return {
    days: Math.floor(s / 86400),
    hours: Math.floor(s / 3600) % 24,
    minutes: Math.floor(s / 60) % 60,
    seconds: s % 60,
  };
}

/** Poster ground: brand yellow with faint espresso sale stripes. */
const POSTER_BG =
  "repeating-linear-gradient(135deg, transparent 0 14px, color-mix(in srgb, var(--bk-secondary) 6%, transparent) 14px 16px)";
/** Struck price on yellow: the danger red deepened toward espresso. */
const STRUCK_ON_YELLOW = "color-mix(in srgb, var(--bk-danger) 55%, var(--bk-secondary))";
/** The paid price takes the room the sticker leaves, divided across its
 *  own characters, so a longer price shrinks instead of running into it. */
function posterPriceSize(amount: string): string {
  const ems = (amount.length * 0.6).toFixed(2);
  return `clamp(34px, calc((100cqi - 2.75rem) / ${ems}), 66px)`;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** The day-hour-minute-second boxes on the espresso strip. Ticks once a
 *  second while the tab is visible and recomputes from the wall clock on
 *  return; calls `onEnd` once the end has passed. Renders "--" until
 *  mounted so server and client markup agree. */
const DealClock = memo(function DealClock({
  endMs,
  label,
  locale,
  onEnd,
}: {
  endMs: number;
  label: string;
  locale: LocaleCode;
  onEnd: () => void;
}) {
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    let id: ReturnType<typeof setInterval> | null = null;
    const update = () => {
      const left = Math.max(0, endMs - Date.now());
      setRemaining(left);
      if (left === 0) {
        if (id !== null) clearInterval(id);
        id = null;
        onEnd();
      }
    };
    update();
    if (endMs > Date.now()) id = setInterval(update, 1000);
    const onVis = () => {
      if (document.hidden) {
        if (id !== null) clearInterval(id);
        id = null;
      } else if (id === null && endMs > Date.now()) {
        update();
        id = setInterval(update, 1000);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      if (id !== null) clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [endMs, onEnd]);

  const tick = remaining === null ? null : splitDealCountdown(remaining);
  const rtl = readsRtl(locale);
  const units: [number | undefined, string][] = [
    [tick?.days, xs("dealDays", locale)],
    [tick?.hours, xs("dealHours", locale)],
    [tick?.minutes, xs("dealMinutes", locale)],
    [tick?.seconds, xs("dealSeconds", locale)],
  ];

  return (
    <div
      role="timer"
      aria-live="off"
      aria-label={
        tick
          ? xs("dealClockAria", locale, { label, d: tick.days, h: tick.hours, m: tick.minutes })
          : label
      }
      className={cn(
        "flex items-center justify-between gap-2 bg-bk-secondary px-3.5 py-2.5 text-bk-on-secondary",
        rtl && "flex-row-reverse",
      )}
    >
      <span className="font-bk-body text-xs font-bold" data-i18n-field="deal_spotlight.clock_label_i18n">
        {label}
      </span>
      {/* Days → seconds read left to right in every locale, like the offer clock. */}
      <span aria-hidden="true" className="flex gap-1.5" dir="ltr">
        {units.map(([value, unit], i) => (
          <span
            key={unit}
            className="flex min-w-[40px] flex-col items-center rounded-[8px] px-0.5 pb-0.5 pt-1"
            style={{ backgroundColor: "color-mix(in srgb, var(--bk-primary) 14%, transparent)" }}
          >
            <span
              key={i === 3 ? (value ?? "ph") : undefined}
              className={cn(
                "font-bk-display text-[17px] font-black leading-tight tabular-nums text-bk-primary",
                i === 3 && "motion-safe:animate-[bk-tick_var(--bk-duration-base)_ease-out]",
              )}
            >
              {value === undefined ? "--" : pad(value)}
            </span>
            <span className="font-bk-body text-[9px] font-bold leading-tight opacity-75">{unit}</span>
          </span>
        ))}
      </span>
    </div>
  );
});

export function DealPoster({
  title,
  tag,
  endMs,
  clockLabel,
  compareLabel,
  price,
  compareAt,
  discountPct,
  qty,
  showSavings,
  locale,
  flash,
  plateRef,
  onEnd,
}: {
  title: string;
  /** Short line beside the title (e.g. «لحد ٣١ كانون الأول»); empty = none. */
  tag: string;
  endMs: number;
  clockLabel: string;
  compareLabel: string;
  price: number;
  compareAt: number;
  discountPct: number;
  qty: number;
  showSavings: boolean;
  locale: LocaleCode;
  flash: boolean;
  plateRef: React.RefObject<HTMLDivElement | null>;
  onEnd: () => void;
}) {
  const rtl = readsRtl(locale);
  const paid = formatPriceParts(price, locale);
  const saving = (compareAt - price) * qty;
  const row = cn("flex items-center justify-between gap-2.5", rtl && "flex-row-reverse");

  return (
    <div
      ref={plateRef}
      data-price-row
      data-deal-poster
      className="scroll-mt-24 overflow-hidden rounded-[18px] bg-bk-primary text-bk-secondary"
      style={{
        backgroundImage: POSTER_BG,
        boxShadow: flash ? "0 0 0 3px var(--bk-accent)" : undefined,
      }}
    >
      <div className={cn(row, "px-3.5 pt-3")}>
        <span
          className="font-bk-display text-[18px] font-black leading-tight"
          data-i18n-field="deal_spotlight.title_i18n"
        >
          {title}
        </span>
        {tag && (
          <span
            className="shrink-0 whitespace-nowrap rounded-bk-pill border-[1.5px] border-bk-secondary px-2 py-0.5 font-bk-body text-[11px] font-bold leading-tight"
            data-i18n-field="deal_spotlight.tag_i18n"
          >
            {tag}
          </span>
        )}
      </div>

      <div className={cn(row, "px-3.5 pb-3 pt-1")}>
        <div
          className={cn("flex min-w-0 flex-1 flex-col", rtl ? "items-end" : "items-start")}
          style={{ containerType: "inline-size" }}
          aria-hidden="true"
        >
          <span className={cn("flex items-center gap-1.5", rtl && "flex-row-reverse")}>
            <span
              className="font-bk-body text-[13px] font-bold"
              data-i18n-field="deal_spotlight.compare_label_i18n"
            >
              {compareLabel}
            </span>
            <span
              className="whitespace-nowrap font-bk-display text-[18px] font-bold leading-tight tabular-nums line-through"
              style={{
                color: STRUCK_ON_YELLOW,
                textDecorationColor: "var(--bk-danger)",
                textDecorationThickness: "2px",
                textDecorationSkipInk: "none",
              }}
            >
              <bdi>{formatPrice(compareAt, locale)}</bdi>
            </span>
          </span>
          <bdi className="flex items-baseline gap-1.5 whitespace-nowrap font-bk-display font-black leading-none tabular-nums">
            <span
              className="text-[length:clamp(40px,13vw,66px)] tracking-[-0.03em]"
              style={{ fontSize: posterPriceSize(paid.amount) }}
            >
              {paid.amount}
            </span>
            <span className="text-[16px] font-black">{paid.currency}</span>
          </bdi>
          {showSavings && saving > 0 && (
            <span className="mt-1 font-bk-body text-[13px] font-black">
              {xs("youSave", locale, { amount: formatPrice(saving, locale) })}
              {qty > 1 ? ` ${xs("onQty", locale, { count: qty })}` : ""}
            </span>
          )}
        </div>
        {/* The tilt sits on the wrapper: the pop-in animation ends on
            `transform: none` and would undo a tilt on the same element. */}
        <span aria-hidden="true" className="shrink-0 -rotate-[10deg]">
          <span className="flex w-[72px] flex-col items-center justify-center rounded-[14px] bg-bk-secondary px-2 py-3 text-bk-primary shadow-bk-card motion-safe:animate-[bk-seal-in_var(--bk-duration-reveal)_cubic-bezier(.2,.9,.3,1.3)_both]">
            <span className="font-bk-display text-[24px] font-black leading-none tabular-nums">
              <bdi>{formatPercent(discountPct, locale)}</bdi>
            </span>
            <span className="mt-1 font-bk-body text-[11px] font-bold leading-none text-bk-on-secondary">
              {xs("discount", locale)}
            </span>
          </span>
        </span>
      </div>
      <span className="sr-only">
        {title}. {xs("priceSr", locale, { new: formatPrice(price, locale), old: formatPrice(compareAt, locale) })}
      </span>

      <DealClock endMs={endMs} label={clockLabel} locale={locale} onEnd={onEnd} />
    </div>
  );
}
