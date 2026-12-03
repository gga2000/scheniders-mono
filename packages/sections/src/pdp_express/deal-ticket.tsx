"use client";

// Express deal ticket (`deal_spotlight`): a dated deal drawn as one espresso
// ticket in place of the price plate and the offer clock — the deal's name
// on a yellow tab, the struck price, the paid price at poster size, the true
// discount as a seal, the saving, and a day-hour-minute-second clock that
// counts to the merchant's real end date. Ali's concept A «التذكرة الذهبية»
// (2026-12-03). The ticket only draws for a real future end: when the clock
// reaches zero it hands back to the plain plate (`onEnd`).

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

/** Ticket ground: the espresso partner colour, lit a little at the top. */
const TICKET_BG =
  "linear-gradient(160deg, color-mix(in srgb, var(--bk-secondary) 86%, white), color-mix(in srgb, var(--bk-secondary) 78%, black) 62%)";
/** Deep espresso for the gap between the yellow hairline and the glow. */
const TICKET_DEEP = "color-mix(in srgb, var(--bk-secondary) 78%, black)";
/** Yellow hairline, a dark gap, then a faint yellow glow: the gold frame. */
const TICKET_FRAME = `inset 0 0 0 1px var(--bk-primary), inset 0 0 0 5px ${TICKET_DEEP}, inset 0 0 0 6px color-mix(in srgb, var(--bk-primary) 35%, transparent)`;
/** Struck price on the dark ground: the danger red lifted toward cream. */
const STRUCK_ON_DARK = "color-mix(in srgb, var(--bk-danger) 70%, var(--bk-on-secondary))";
/** Saving pill: the success green, readable on espresso. */
const SAVE_INK = "color-mix(in srgb, var(--bk-success) 70%, var(--bk-on-secondary))";
const SAVE_BG = "color-mix(in srgb, var(--bk-success) 16%, transparent)";
/** The paid price takes the room the seal leaves, divided across its own
 *  characters, so a longer price shrinks instead of running under the seal. */
function dealPriceSize(amount: string): string {
  const ems = (amount.length * 0.6).toFixed(2);
  return `clamp(30px, calc((100cqi - 2.5rem) / ${ems}), 50px)`;
}

const pad = (n: number) => String(n).padStart(2, "0");

function GiftIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="15"
      height="15"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="8" width="18" height="4" rx="1" />
      <path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5C9 3 11 5 12 8c1-3 3-5 4.5-5a2.5 2.5 0 0 1 0 5" />
    </svg>
  );
}

/** The day-hour-minute-second boxes. Ticks once a second while the tab is
 *  visible and recomputes from the wall clock on return; calls `onEnd` once
 *  the end has passed. Renders "--" until mounted so server and client
 *  markup agree. */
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
      className={cn("flex items-center justify-between gap-2 pb-3 pt-2.5", rtl && "flex-row-reverse")}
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
            style={{ backgroundColor: "color-mix(in srgb, var(--bk-on-secondary) 9%, transparent)" }}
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

export function DealTicket({
  title,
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
  const row = cn("flex items-center justify-between gap-3", rtl && "flex-row-reverse");

  return (
    <div
      ref={plateRef}
      data-price-row
      data-deal-ticket
      className="relative scroll-mt-24 overflow-hidden rounded-[18px] px-4 pt-8 text-bk-on-secondary"
      style={{
        backgroundImage: TICKET_BG,
        boxShadow: flash ? `${TICKET_FRAME}, 0 0 0 3px var(--bk-accent)` : TICKET_FRAME,
      }}
    >
      {/* A slow light sweep across the ticket; transform-only, off when
          the shopper asks for reduced motion. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 hidden motion-safe:block motion-safe:animate-[bk-deal-sheen_3.6s_ease-in-out_0.6s_infinite]"
        style={{
          backgroundImage:
            "linear-gradient(105deg, transparent 30%, color-mix(in srgb, var(--bk-primary) 18%, transparent) 45%, transparent 60%)",
          transform: "translateX(100%)",
        }}
      />
      <span
        className="absolute left-1/2 top-0 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-b-[12px] bg-bk-primary px-3.5 pb-2 pt-1.5 font-bk-display text-[13px] font-black leading-none text-bk-secondary"
        data-i18n-field="deal_spotlight.title_i18n"
      >
        <GiftIcon />
        {title}
      </span>

      <div className={row}>
        <div
          className={cn("flex min-w-0 flex-1 flex-col", rtl ? "items-end" : "items-start")}
          style={{ containerType: "inline-size" }}
          aria-hidden="true"
        >
          <span className={cn("flex items-center gap-2", rtl && "flex-row-reverse")}>
            <span
              className="font-bk-body text-xs font-bold opacity-75"
              data-i18n-field="deal_spotlight.compare_label_i18n"
            >
              {compareLabel}
            </span>
            <span
              className="whitespace-nowrap font-bk-display text-[17px] font-bold leading-tight tabular-nums line-through"
              style={{
                color: STRUCK_ON_DARK,
                textDecorationColor: "var(--bk-danger)",
                textDecorationThickness: "2px",
                textDecorationSkipInk: "none",
              }}
            >
              <bdi>{formatPrice(compareAt, locale)}</bdi>
            </span>
          </span>
          <bdi className="mt-1 flex items-baseline gap-1.5 whitespace-nowrap font-bk-display font-black leading-none tabular-nums">
            <span
              className="text-[length:clamp(34px,11vw,50px)] tracking-[-0.02em] text-bk-primary"
              style={{ fontSize: dealPriceSize(paid.amount) }}
            >
              {paid.amount}
            </span>
            <span className="text-[15px] font-bold">{paid.currency}</span>
          </bdi>
          {showSavings && saving > 0 && (
            <span
              className="mt-2 inline-flex items-center rounded-bk-pill px-2.5 py-0.5 font-bk-body text-xs font-bold"
              style={{ color: SAVE_INK, backgroundColor: SAVE_BG }}
            >
              {xs("youSave", locale, { amount: formatPrice(saving, locale) })}
              {qty > 1 ? ` ${xs("onQty", locale, { count: qty })}` : ""}
            </span>
          )}
        </div>
        <span
          aria-hidden="true"
          className="flex h-[78px] w-[78px] shrink-0 -rotate-[8deg] flex-col items-center justify-center rounded-bk-pill bg-bk-primary text-bk-secondary motion-safe:animate-[bk-seal-in_var(--bk-duration-reveal)_cubic-bezier(.2,.9,.3,1.3)_both]"
          style={{
            boxShadow: `0 0 0 4px ${TICKET_DEEP}, 0 0 0 5px color-mix(in srgb, var(--bk-primary) 50%, transparent)`,
          }}
        >
          <span className="font-bk-display text-[26px] font-black leading-none tabular-nums">
            <bdi>{formatPercent(discountPct, locale)}</bdi>
          </span>
          <span className="mt-0.5 font-bk-body text-[12px] font-bold leading-none">
            {xs("discount", locale)}
          </span>
        </span>
      </div>
      <span className="sr-only">
        {title}. {xs("priceSr", locale, { new: formatPrice(price, locale), old: formatPrice(compareAt, locale) })}
      </span>

      {/* The tear line, with a notch cut into each edge. */}
      <div
        aria-hidden="true"
        className="relative -mx-4 mt-3.5 border-t-2 border-dashed"
        style={{ borderColor: "color-mix(in srgb, var(--bk-primary) 35%, transparent)" }}
      >
        <span className="absolute -right-2 -top-[9px] h-4 w-4 rounded-bk-pill bg-bk-surface" />
        <span className="absolute -left-2 -top-[9px] h-4 w-4 rounded-bk-pill bg-bk-surface" />
      </div>

      <DealClock endMs={endMs} label={clockLabel} locale={locale} onEnd={onEnd} />
    </div>
  );
}
