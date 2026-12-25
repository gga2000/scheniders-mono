// A price on a number plate (the strip carries the currency), and the green
// road sign that says a product fits the shopper's car.

import type { ReactNode } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { formatPriceParts } from "../../../helpers/format";
import { cn } from "../../../helpers/utils";
import { T2Icon } from "../icons";

export function PricePlate({ price, locale, big = false }: { price: number; locale: LocaleCode; big?: boolean }) {
  const p = formatPriceParts(price, locale);
  return (
    <span className="lv-plate inline-flex items-stretch overflow-hidden whitespace-nowrap [direction:ltr]">
      <span className={cn("grid place-items-center bg-bk-primary px-1.5 font-bk-body font-bold text-bk-on-primary", big ? "text-[13px] lg:px-3 lg:text-[16px]" : "text-[10.5px]")}>{p.currency}</span>
      <bdi className={cn("px-2.5 font-bk-display font-black tabular-nums leading-none text-bk-ink", big ? "py-2.5 text-[28px] lg:px-4 lg:text-[42px]" : "py-2 text-[19px] lg:text-[25px]")}>{p.amount}</bdi>
    </span>
  );
}

export function FitSign({ children, note }: { children: ReactNode; note?: string }) {
  return (
    <div className="lv-sign flex min-h-[72px] items-center gap-4 rounded-2xl bg-bk-success px-6 py-4 text-[color:var(--bk-ink-on-success)]">
      <T2Icon name="check" className="size-7 shrink-0" />
      <p className="min-w-0 font-bk-display text-[21px] font-extrabold leading-[1.3] lg:text-[24px]">
        {children}
        {note && <span className="block font-bk-body text-[15px] font-medium tabular-nums opacity-85">{note}</span>}
      </p>
    </div>
  );
}
