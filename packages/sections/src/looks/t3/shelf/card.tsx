// Shelf's product card: everything a shopper with a list needs, nothing
// else. Photo, name, one fact, price, and the add button beside it.

import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, LowStock, PHOTO_EDGE, ProductPhoto, cardLine, productHref } from "../shared";

function ShelfCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const line = cardLine(product);
  return (
    <article className={cn("flex flex-col", readsRtl(locale) ? "text-right [direction:rtl]" : "text-left")}>
      <StoreLink href={productHref(product)} aria-label={product.name} className={cn("group relative block aspect-square overflow-hidden rounded-[1.25rem] bg-bk-surface-alt lg:rounded-3xl", PHOTO_EDGE)}>
        <ProductPhoto product={product} priority={priority} sizes="(min-width:1024px) 300px, 50vw" className="transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none" />
        <CardClip product={product} locale={locale} />
      </StoreLink>
      <StoreLink href={productHref(product)} className="mt-3 flex flex-1 flex-col">
        <span className="font-semibold leading-snug text-pretty lg:text-lg">{cardName(product)}</span>
        {line && <span className="mt-0.5 line-clamp-1 text-sm text-bk-ink-soft">{line}</span>}
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
      <div className="mt-1.5 flex min-h-11 items-center justify-between gap-3">
        <LookPrice product={product} locale={locale} className="text-[1.05rem] font-bold lg:text-xl" />
        <CardBuy product={product} locale={locale} />
      </div>
    </article>
  );
}

function ShelfHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-5 pt-6 lg:mb-8 lg:pt-10", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="font-bk-display text-[1.8rem] font-bold leading-tight lg:text-[2.75rem]">{heading}</h2>
      {subheading && <p className="mt-1 text-bk-ink-soft">{subheading}</p>}
    </div>
  );
}

export const shelfGrid: LookGrid = {
  Card: ShelfCard,
  gridClassName: "grid grid-cols-2 gap-x-3 gap-y-7 md:grid-cols-4 md:gap-x-6 md:gap-y-12",
  boxClassName: "mx-auto max-w-[80rem]",
  Heading: ShelfHeading,
};
