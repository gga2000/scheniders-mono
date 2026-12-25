// A price on a number plate: the strip carries the currency.

import type { LocaleCode } from "@scheniders/shared";
import { formatPriceParts } from "../../../helpers/format";
import { cn } from "../../../helpers/utils";

export function PricePlate({ price, locale, big = false }: { price: number; locale: LocaleCode; big?: boolean }) {
  const p = formatPriceParts(price, locale);
  return (
    <span className="lv-plate inline-flex items-stretch overflow-hidden whitespace-nowrap [direction:ltr]">
      <span className={cn("grid place-items-center bg-bk-primary px-1.5 font-bk-body font-bold text-bk-on-primary", big ? "text-[13px] lg:px-3 lg:text-[16px]" : "text-[10.5px]")}>{p.currency}</span>
      <bdi className={cn("px-2.5 font-bk-display font-black tabular-nums leading-none text-bk-ink", big ? "py-2.5 text-[28px] lg:px-4 lg:text-[42px]" : "py-2 text-[19px] lg:text-[25px]")}>{p.amount}</bdi>
    </span>
  );
}
