import type { ReactNode } from "react";
import Image from "next/image";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { formatPrice, formatPriceParts } from "@scheniders/sections/helpers/format";
import { readingRowClass, readingTextClass } from "@scheniders/sections/helpers/reading";
import { SOFT_RECEIPT } from "@scheniders/sections/helpers/soft-commerce";
import { cn } from "@scheniders/sections/helpers/utils";
import { PHOTOS_SHOWN } from "@/lib/basket-picture";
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

/** The receipt of a basket: its lines, and what is paid at the door under them. */
export function BasketReceipt({ locale, total, paid = false, children }: { locale: LocaleCode; total: number; paid?: boolean; children: ReactNode }) {
  return (
    <div className={cn(SOFT_RECEIPT, "px-4 pb-2.5 pt-2")}>
      {children}
      <div className={cn("mt-1.5 flex items-center justify-between gap-3 border-t border-dashed border-bk-ink/20 pt-2.5", readingRowClass(locale))}>
        <div className={cn("flex items-center gap-2 font-bk-body font-bold", readingRowClass(locale))}>
          <p>{resolveI18n(paid ? S.total : S.atDoor, locale)}</p>
          {paid ? <span className="rounded-bk-pill bg-bk-success/15 px-2 py-0.5 text-xs">{resolveI18n(S.paid, locale)}</span> : null}
        </div>
        <p className="shrink-0 whitespace-nowrap font-bk-display text-[22px] font-black tabular-nums">
          <bdi>{formatPrice(total, locale)}</bdi>
        </p>
      </div>
    </div>
  );
}

/** A photo of each product side by side, as the link's picture shows them: the last one counts what does not fit. Lower on a short screen, so the first field still shows. */
export function BasketPhotos({ photos, products, locale }: { photos: readonly string[]; products: number; locale: LocaleCode }) {
  const shown = photos.slice(0, PHOTOS_SHOWN);
  if (shown.length === 0) return null;
  const rest = shown.length === PHOTOS_SHOWN && products > PHOTOS_SHOWN ? products - PHOTOS_SHOWN + 1 : 0;
  return (
    <div className={cn("my-4 flex", shown.length > 2 ? "gap-2" : "gap-3", readingRowClass(locale))}>
      {shown.map((photo, i) => (
        <div key={`${i}:${photo}`} className={cn("relative min-w-0 flex-1 overflow-hidden rounded-[14px] bg-bk-surface-alt", shown.length === 1 ? "aspect-[3/2] max-h-[28svh]" : "aspect-square max-h-[21svh]")}>
          <Image src={photo} alt="" fill priority sizes={`(min-width: 448px) ${Math.ceil(416 / shown.length)}px, ${Math.ceil(100 / shown.length)}vw`} className="object-cover" />
          {rest > 0 && i === shown.length - 1 ? (
            <span className="absolute inset-0 flex items-center justify-center bg-bk-ink/60 font-bk-display text-2xl font-bold tabular-nums text-bk-surface">+{rest}</span>
          ) : null}
        </div>
      ))}
    </div>
  );
}
