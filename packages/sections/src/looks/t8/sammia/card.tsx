// Sammia's product card: a small radio. The photo is its face, under it the
// holes its sound comes from, and beside them its one knob, the way to buy.

import type { LookCardProps, LookGrid } from "../../types";
import { StoreLink } from "../../../helpers/store-context";
import { CardClip } from "../../../helpers/clip-mark";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, LowStock, ProductPhoto, productHref } from "../../t3/shared";

function SammiaCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  return (
    <article className={cn("group flex flex-col rounded-[1.6rem] bg-bk-surface-alt p-2 pb-3.5 lg:rounded-[2.4rem] lg:p-3.5 lg:pb-6", readsRtl(locale) ? "text-right [direction:rtl]" : "text-left")}>
      <StoreLink href={productHref(product)} aria-label={product.name} className="relative block aspect-square overflow-hidden rounded-[1.15rem] bg-bk-surface lg:rounded-[1.6rem]">
        <ProductPhoto product={product} priority={priority} sizes="(min-width:1024px) 320px, 50vw" className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none" />
        <CardClip product={product} locale={locale} />
      </StoreLink>
      {/* The knob becomes a counter once it is in the bag, and the holes
          make room for it. */}
      <div className="mt-2 flex items-center gap-2 ps-1.5 lg:mt-3.5 lg:gap-4 lg:ps-2">
        <span aria-hidden="true" className="sammia-holes h-[2.1rem] min-w-0 flex-1 lg:h-[2.6rem]" />
        <CardBuy product={product} locale={locale} onPhoto />
      </div>
      <StoreLink href={productHref(product)} className="mt-2 flex flex-1 flex-col px-1.5 lg:mt-3 lg:px-2">
        <span className="text-[.95rem] font-semibold leading-snug text-pretty lg:text-lg lg:leading-snug">{cardName(product)}</span>
        <LookPrice product={product} locale={locale} className="mt-auto pt-0.5 font-bk-display text-[1.5rem] font-black leading-tight lg:text-[2rem]" showOff />
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
    </article>
  );
}

function SammiaHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-7 px-1 lg:mb-12", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="font-bk-display text-[3.1rem] font-black leading-[1.2] lg:text-[7rem] lg:leading-[1.15]">{heading}</h2>
      {subheading && <p className="mt-1 text-lg text-bk-ink-soft lg:mt-3 lg:text-2xl">{subheading}</p>}
    </div>
  );
}

export const sammiaGrid: LookGrid = {
  Card: SammiaCard,
  gridClassName: "grid grid-cols-2 gap-2.5 md:grid-cols-3 lg:grid-cols-4 lg:gap-6",
  boxClassName: "mx-auto max-w-[90rem]",
  Heading: SammiaHeading,
};
