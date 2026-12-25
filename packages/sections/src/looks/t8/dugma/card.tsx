// Dugma's product card: a lit compartment of the machine. The product stands
// behind the steel spring, and its price is on the white rail under it.

import type { LookCardProps, LookGrid } from "../../types";
import { StoreLink } from "../../../helpers/store-context";
import { CardClip } from "../../../helpers/clip-mark";
import { discountPercent, formatPercent, formatPriceParts } from "../../../helpers/format";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, LowStock, ProductPhoto, productHref } from "../../t3/shared";

function DugmaCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const off = discountPercent(product.price, product.compare_at_price);
  return (
    <article className={cn("group flex flex-col", readsRtl(locale) ? "text-right [direction:rtl]" : "text-left")}>
      <div className="relative">
        <StoreLink href={productHref(product)} aria-label={product.name} className="relative block aspect-[4/4.6] overflow-hidden rounded-t-[.9rem] bg-bk-surface-alt lg:rounded-t-[1.3rem]">
          <ProductPhoto product={product} priority={priority} sizes="(min-width:1024px) 340px, 50vw" className="transition-transform duration-700 group-hover:scale-[1.03] motion-reduce:transition-none" />
          <CardClip product={product} locale={locale} />
          <span aria-hidden="true" className="dug-light" />
        </StoreLink>
        <span aria-hidden="true" className="dug-coil" />
        <div className="absolute end-2 top-2.5 z-[1] lg:end-3.5 lg:top-4">
          <CardBuy product={product} locale={locale} onPhoto />
        </div>
      </div>
      <StoreLink href={productHref(product)} className="relative flex flex-1 flex-col">
        <span className="flex min-h-[2.9rem] flex-wrap content-center items-center gap-x-2 gap-y-1.5 rounded-b-[.9rem] bg-bk-primary px-3 py-2.5 text-bk-on-primary shadow-[0_.6rem_1.2rem_rgb(0_45_32/.35)] lg:min-h-[4.2rem] lg:rounded-b-[1.3rem] lg:px-5">
          <LookPrice product={{ price: product.price, compare_at_price: null }} locale={locale} className="font-bk-display text-[1.45rem] font-black leading-none lg:text-[2.1rem]" />
          {off !== null && (
            <span className="flex items-center gap-1.5 text-xs font-bold tabular-nums lg:text-base">
              <s className="font-normal opacity-70"><bdi>{formatPriceParts(product.compare_at_price ?? 0, locale).amount}</bdi></s>
              <span dir="ltr" className="text-[#b3131f]">−{formatPercent(off, locale)}</span>
            </span>
          )}
        </span>
        <span className="mt-3 px-1 font-bold leading-snug text-pretty lg:mt-5 lg:px-1.5 lg:text-xl lg:leading-snug">{cardName(product)}</span>
        <span className="px-1 lg:px-1.5"><LowStock product={product} threshold={lowStockThreshold} locale={locale} /></span>
      </StoreLink>
    </article>
  );
}

function DugmaHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-7 lg:mb-12", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="font-bk-display text-[3.2rem] font-black leading-[1.12] lg:text-[7rem] lg:leading-[1.1]">{heading}</h2>
      {subheading && <p className="mt-4 text-lg font-medium text-bk-ink-soft lg:mt-8 lg:text-2xl">{subheading}</p>}
    </div>
  );
}

export const dugmaGrid: LookGrid = {
  Card: DugmaCard,
  gridClassName: "grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-7 lg:gap-y-14",
  boxClassName: "mx-auto max-w-[86rem]",
  Heading: DugmaHeading,
};
