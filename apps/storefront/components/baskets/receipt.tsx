import type { ReactNode } from "react";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { formatPrice, formatPriceParts } from "@scheniders/sections/helpers/format";
import { readingRowClass, readingTextClass } from "@scheniders/sections/helpers/reading";
import { SOFT_RECEIPT } from "@scheniders/sections/helpers/soft-commerce";
import { cn } from "@scheniders/sections/helpers/utils";
import { Said } from "@scheniders/sections/helpers/voice";
import { S } from "./strings";

/** One line of a basket's receipt: what it is, and what it costs at the far end. */
export function ReceiptLine({ locale, children, value }: { locale: LocaleCode; children: ReactNode; value?: ReactNode }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 py-[7px] text-[15px]", readingRowClass(locale))}>
      <div className={cn("min-w-0 text-pretty font-bk-body text-bk-ink-soft", readingTextClass(locale))}>{children}</div>
      {value ? <div className="shrink-0 whitespace-nowrap font-bk-display font-bold tabular-nums text-bk-ink">{value}</div> : null}
    </div>
  );
}

/** What a line costs; nothing is a gift. */
export function Amount({ of, locale }: { of: number; locale: LocaleCode }) {
  return of === 0 ? resolveI18n(S.free, locale) : <bdi>{formatPriceParts(of, locale).amount}</bdi>;
}

/** What comes off the total, when something does. */
export function OffLine({ name, of, locale }: { name: string; of: number; locale: LocaleCode }) {
  if (of === 0) return null;
  return (
    <ReceiptLine locale={locale} value={<bdi>−<Amount of={of} locale={locale} /></bdi>}>
      <p><Said>{name}</Said></p>
    </ReceiptLine>
  );
}

/** The last line: what is paid at the door, or what it all came to. */
export function TotalLine({ locale, total, atDoor = true, beside }: {
  locale: LocaleCode;
  total: number;
  atDoor?: boolean;
  /** A word after its name: paid, or that the delivery is not in it. */
  beside?: ReactNode;
}) {
  return (
    <div className={cn("mt-1.5 flex items-center justify-between gap-3 border-t border-dashed border-bk-ink/20 pt-2.5", readingRowClass(locale))}>
      <div className={cn("flex items-center gap-2 font-bk-body font-bold", readingRowClass(locale))}>
        <p><Said>{resolveI18n(atDoor ? S.atDoor : S.total, locale)}</Said></p>
        {beside}
      </div>
      <p className="shrink-0 whitespace-nowrap font-bk-display text-[22px] font-black tabular-nums">
        <bdi>{formatPrice(total, locale)}</bdi>
      </p>
    </div>
  );
}

/** The receipt's card, around its lines. */
export function BasketReceipt({ children }: { children: ReactNode }) {
  return <div className={cn(SOFT_RECEIPT, "px-4 pb-2.5 pt-2")}>{children}</div>;
}
