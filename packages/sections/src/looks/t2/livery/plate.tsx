// A price on a number plate (the strip carries the currency), and the green
// road sign that says a product fits the shopper's car.

import type { ReactNode } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { formatPriceParts } from "../../../helpers/format";
import { cn } from "../../../helpers/utils";
import { T2Icon } from "../icons";

export function PricePlate({ price, locale }: { price: number; locale: LocaleCode }) {
  const p = formatPriceParts(price, locale);
  return (
    <span className="lv-plate inline-flex items-stretch overflow-hidden whitespace-nowrap [direction:ltr]">
      <span className="lv-coin grid place-items-center bg-bk-primary px-1.5 font-bk-body text-[10.5px] font-bold text-bk-on-primary">{p.currency}</span>
      <bdi className="lv-amount px-2.5 py-2 font-bk-display text-[19px] font-black tabular-nums leading-none text-bk-ink lg:text-[25px]">{p.amount}</bdi>
    </span>
  );
}

/** As tall as the plate where it answers one, so nothing under it moves when it takes its place. */
export function FitSign({ children, note, action, className }: { children: ReactNode; note?: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("lv-sign flex min-h-16 items-center gap-4 rounded-2xl bg-bk-success px-5 py-3 text-[color:var(--bk-ink-on-success)] lg:px-6", className)}>
      <T2Icon name="check" className="size-7 shrink-0" />
      <p className="min-w-0 flex-1 text-balance font-bk-display text-[20px] font-extrabold leading-[1.3] lg:text-[24px]">
        {children}
        {note && <span className="block font-bk-body text-[15px] font-medium tabular-nums">{note}</span>}
      </p>
      {action}
    </div>
  );
}
