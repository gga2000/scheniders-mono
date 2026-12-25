// Fuse's product card: the photo, and the price on a black battery that
// lies across its foot.

import type { LookCardProps, LookGrid } from "../../types";
import { StoreLink } from "../../../helpers/store-context";
import { CardClip } from "../../../helpers/clip-mark";
import { discountPercent, formatPercent, formatPriceParts } from "../../../helpers/format";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, LowStock, ProductPhoto, productHref } from "../../t3/shared";

function FuseCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const off = discountPercent(product.price, product.compare_at_price);
  return (
    <article className={cn("group flex flex-col", readsRtl(locale) ? "text-right [direction:rtl]" : "text-left")}>
      <div className="relative">
        <StoreLink href={productHref(product)} aria-label={product.name} className="relative block aspect-[4/4.7] overflow-hidden rounded-[1.6rem] bg-bk-surface-alt lg:rounded-[2.4rem]">
          <ProductPhoto product={product} priority={priority} sizes="(min-width:1024px) 340px, 50vw" className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none" />
          <CardClip product={product} locale={locale} />
        </StoreLink>
        <div className="absolute end-2.5 top-2.5 z-[1] lg:end-4 lg:top-4">
          <CardBuy product={product} locale={locale} onPhoto />
        </div>
        <StoreLink href={productHref(product)} tabIndex={-1} aria-hidden="true" className="fuse-tag absolute -bottom-4 start-2 z-[1] block rounded-[.8rem] bg-bk-primary px-3 py-1 text-bk-on-primary lg:-bottom-6 lg:start-4 lg:rounded-[1.1rem] lg:px-5 lg:py-2">
          <LookPrice product={{ price: product.price, compare_at_price: null }} locale={locale} className={cn("font-bk-display font-black leading-[1.35] lg:text-[1.9rem]", product.price < 1_000_000 ? "text-[1.35rem]" : "text-[1.1rem]")} />
        </StoreLink>
      </div>
      <StoreLink href={productHref(product)} className="mt-6 flex flex-1 flex-col px-1.5 lg:mt-9 lg:px-2">
        <span className="font-bold leading-snug text-pretty lg:text-xl lg:leading-snug">{cardName(product)}</span>
        {off !== null && (
          <span className="mt-0.5 flex gap-2 text-sm tabular-nums lg:text-base">
            <s className="opacity-70"><bdi>{formatPriceParts(product.compare_at_price ?? 0, locale).amount}</bdi></s>
            <b dir="ltr" className="text-bk-danger">−{formatPercent(off, locale)}</b>
          </span>
        )}
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
    </article>
  );
}

function FuseHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-7 lg:mb-12", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="font-bk-display text-[3.1rem] font-black leading-[1.12] lg:text-[7rem] lg:leading-[1.1]">{heading}</h2>
      {subheading && <p className="mt-2 text-lg font-medium text-bk-ink-soft lg:mt-4 lg:text-2xl">{subheading}</p>}
    </div>
  );
}

export const fuseGrid: LookGrid = {
  Card: FuseCard,
  gridClassName: "grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-7 lg:gap-y-16",
  boxClassName: "mx-auto max-w-[86rem]",
  Heading: FuseHeading,
};
