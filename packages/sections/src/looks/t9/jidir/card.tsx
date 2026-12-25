// Jidir's product card: the photo, with the price on a blue enamel plate over
// its foot, like the plate that numbers a house. The add button is a small
// plate of its own in the photo's corner.

import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, LowStock, ProductPhoto, productHref } from "../../t3/shared";
import { EnamelStyle } from "./enamel";

function JidirCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const rtl = readsRtl(locale);
  return (
    <article className="flex flex-col [container-type:inline-size]">
      <EnamelStyle />
      <div className="relative">
        <StoreLink href={productHref(product)} aria-label={product.name} className="group relative block aspect-[5/6] overflow-hidden rounded-[1.25rem] bg-bk-surface-alt lg:rounded-[1.75rem]">
          <ProductPhoto
            product={product}
            priority={priority}
            sizes="(min-width:1024px) 23vw, 50vw"
            className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none"
          />
          <CardClip product={product} locale={locale} corner={rtl ? "top-right" : "top-left"} />
        </StoreLink>
        <div className={cn("absolute top-3 z-[2] lg:top-4", rtl ? "left-3 lg:left-4" : "right-3 lg:right-4")}>
          <CardBuy product={product} locale={locale} onPhoto />
        </div>
        <LookPrice
          product={product}
          locale={locale}
          className={cn("enamel pointer-events-none absolute bottom-0 max-w-[94%] translate-y-1/2 px-[7cqw] py-[1.6cqw] font-bk-display text-[clamp(1.35rem,11.5cqw,2.4rem)] font-extrabold leading-[1.3]", rtl ? "right-[5cqw]" : "left-[5cqw]")}
        />
      </div>
      <StoreLink href={productHref(product)} className={cn("flex flex-col px-1.5 pt-[calc(9cqw+1rem)]", rtl ? "items-start text-right [direction:rtl]" : "items-start text-left")}>
        <span className="text-pretty text-[clamp(1.05rem,7cqw,1.5rem)] font-semibold leading-snug">{cardName(product)}</span>
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
    </article>
  );
}

function JidirHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-7 lg:mb-14", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="text-balance font-bk-display text-[3.4rem] font-extrabold leading-[1.2] text-bk-primary lg:text-[7rem]">{heading}</h2>
      {subheading && <p className="mt-1 text-lg font-medium lg:mt-2 lg:text-2xl">{subheading}</p>}
    </div>
  );
}

export const jidirGrid: LookGrid = {
  Card: JidirCard,
  gridClassName:
    "grid grid-cols-2 gap-x-3.5 gap-y-9 [&:not(:has(>:nth-child(2)))]:grid-cols-1 lg:grid-cols-4 lg:gap-x-7 lg:gap-y-14 lg:[&:not(:has(>:nth-child(4)))]:grid-cols-3",
  boxClassName: "mx-auto w-full max-w-[96rem]",
  Heading: JidirHeading,
};
