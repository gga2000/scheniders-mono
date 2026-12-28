// A price on a number plate (the strip carries the currency), and the plate
// that says yes: the strip has run over all of it, and a tick stands there.

import type { CSSProperties, ReactNode } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { formatPriceParts } from "../../../helpers/format";
import { lineWidths, nameWidth } from "../../../helpers/name-width";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";

/** As large as its panel asks for (`--most`), smaller where a long price would
 *  run out of it (`.lv-amount`). Digits of Rubik 900 stand 1.27 of `nameWidth`,
 *  the widest of the title faces. */
export function PricePlate({ price, locale }: { price: number; locale: LocaleCode }) {
  const p = formatPriceParts(price, locale);
  return (
    <span className="lv-plate inline-flex items-stretch overflow-hidden whitespace-nowrap [direction:ltr]" style={{ "--ems": (nameWidth(p.amount) * 1.27).toFixed(2), "--unit": nameWidth(p.currency) } as CSSProperties}>
      <span className="lv-coin grid place-items-center bg-bk-primary font-bk-body font-bold text-bk-on-primary">{p.currency}</span>
      <bdi className="lv-amount font-bk-display font-black leading-none text-bk-ink">{p.amount}</bdi>
    </span>
  );
}

/** As heavy as the letters beside it. */
export function Tick({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4.6" strokeLinejoin="round" aria-hidden="true" className={cn("lv-tick shrink-0", className)}>
      <path pathLength={1} d="m2.6 12.4 6.3 6.3L21.4 5.6" />
    </svg>
  );
}

/** What a filled plate says: a tick, «يركب على», and the car as large as the
 *  plate has room for. */
export function Yes({ over, car, year = "", end }: { over: string; car: string; year?: string; end?: ReactNode }) {
  return (
    <span className="flex w-full items-center gap-3 text-bk-on-primary [container-type:inline-size] lg:gap-4">
      <Tick className="size-9 lg:size-11" />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-3 font-bk-body text-[14px] font-medium leading-[1.4] lg:text-[15px]">
          {over}
          {end}
        </span>
        <bdi className="lv-said block whitespace-nowrap font-bk-display font-black leading-[42px] lg:leading-[52px]" style={{ "--ems": lineWidths(`${car} ${year}`, 1)[0] } as CSSProperties}>
          {car}
          {year && <span className="lv-late"> {year}</span>}
        </bdi>
      </span>
    </span>
  );
}

/** The plate of a part that fits every car: nobody had to ask, so the tick
 *  stays on the strip, and nothing here looks like the button under it. */
export function EveryCar({ children, locale }: { children: ReactNode; locale: LocaleCode }) {
  return (
    <p className={cn("lv-plate lv-every flex min-h-[60px] items-stretch overflow-hidden", readsRtl(locale) && "[--band:right]")}>
      <span className="grid w-[52px] shrink-0 place-items-center bg-bk-primary text-bk-on-primary">
        <Tick className="size-7" />
      </span>
      <span className="min-w-0 self-center px-4 py-2 font-bk-display text-[19px] font-black leading-[1.4] text-bk-ink lg:text-[22px]">{children}</span>
    </p>
  );
}
