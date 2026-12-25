// Qamsala's product card: the piece in the blue, and its sizes sewn along
// the photo's foot as the little white labels a collar has. A size that is
// sold is struck out; the shopper's own size, once he has weighed himself,
// turns blue on every card.

import type { CSSProperties } from "react";
import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { StoreLink } from "../../../helpers/store-context";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { productAxes } from "../../../helpers/variant-axes";
import { CardBuy, LookPrice, LowStock, ProductPhoto, productHref, say } from "../../t3/shared";

/** What fits under a photo half a phone wide, in pixels. */
const ROOM = 160;
const tagWidth = (label: string) => Math.max(24, label.length * 8.2 + 8) + 3;

/** As many sizes as fit in one row, and how many are left out. */
export function sizeRow<T extends { label: string }>(sizes: T[], room = ROOM): { shown: T[]; more: number } {
  let used = 0;
  const n = sizes.findIndex((s) => (used += tagWidth(s.label)) > room);
  const shown = n < 0 ? sizes : sizes.slice(0, Math.max(1, n));
  return { shown, more: sizes.length - shown.length };
}

/** On a blue photo the button is white. */
const WHITE = { "--bk-primary": "#ffffff", "--bk-on-primary": "#0a2fd6" } as CSSProperties;

function QamsalaCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const rtl = readsRtl(locale);
  const { shown, more } = sizeRow(productAxes(product).size?.values ?? []);
  return (
    <article className="flex flex-col [container-type:inline-size]">
      <div className="relative">
        <StoreLink href={productHref(product)} aria-label={product.name} className="group block">
          <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-bk-surface-alt lg:rounded-[1.75rem]">
            <ProductPhoto
              product={product}
              priority={priority}
              sizes="(min-width:1024px) 25vw, 50vw"
              className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none"
            />
            <CardClip product={product} locale={locale} />
          </div>
        </StoreLink>
        <div className={cn("absolute bottom-6 z-[2] rounded-full lg:bottom-9", rtl ? "left-2 lg:left-4" : "right-2 lg:right-4")} style={WHITE}>
          <CardBuy product={product} locale={locale} onPhoto />
        </div>
      </div>
      <StoreLink href={productHref(product)} className={cn("relative flex flex-1 flex-col", rtl ? "items-start text-right [direction:rtl]" : "items-start text-left")}>
        {shown.length > 0 && (
          <span role="img" aria-label={`${say(locale, "المقاسات", "Sizes")}: ${shown.map((s) => s.label).join(" ")}`} className="-mt-3 flex gap-[3px] px-2 lg:-mt-4 lg:gap-1 lg:px-4">
            {shown.map((s) => (
              <span
                key={s.label}
                aria-hidden="true"
                dir="ltr"
                data-size={s.available ? s.label : undefined}
                className={cn(
                  "size-tag flex h-7 min-w-6 items-center justify-center bg-[#f4f5f9] px-1 font-bk-display text-[.76rem] font-extrabold leading-none text-[#0b0d12] lg:h-9 lg:min-w-[2.2rem] lg:px-1.5 lg:text-base",
                  !s.available && "bg-[#a9adba] text-[#0b0d12]/70 line-through",
                )}
              >
                {s.label}
              </span>
            ))}
            {more > 0 && <span aria-hidden="true" dir="ltr" className="flex h-7 items-end pb-0.5 text-xs font-bold lg:h-9 lg:text-sm">+{more}</span>}
          </span>
        )}
        <span className="mt-2.5 text-[clamp(.98rem,7cqw,1.3rem)] font-semibold leading-snug text-pretty lg:mt-4">{cardName(product)}</span>
        <LookPrice product={product} locale={locale} className="mt-1 font-bk-display text-[clamp(1.35rem,11cqw,2rem)] font-black leading-tight" showOff />
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
    </article>
  );
}

function QamsalaHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-7 lg:mb-14", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="font-bk-display text-[4.4rem] font-black leading-[1.2] lg:text-[8.5rem]">{heading}</h2>
      {subheading && <p className="text-lg lg:mt-2 lg:text-2xl">{subheading}</p>}
    </div>
  );
}

export const qamsalaGrid: LookGrid = {
  Card: QamsalaCard,
  gridClassName: "grid grid-cols-2 gap-x-3 gap-y-10 lg:grid-cols-4 lg:gap-x-6 lg:gap-y-16 lg:[&:not(:has(>:nth-child(4)))]:grid-cols-3",
  boxClassName: "mx-auto max-w-[92rem]",
  Heading: QamsalaHeading,
};
