// Lakta's product card: a piece on the green wall with its paper tag hanging
// over the photo's foot. The tag swings as the card comes past, or under a
// mouse. The last one of its kind says so.

import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { StoreLink } from "../../../helpers/store-context";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { unitsLeft } from "../../../helpers/stock";
import { cn } from "../../../helpers/utils";
import { CardBuy, LowStock, ProductPhoto, productHref } from "../../t3/shared";
import { tell } from "../tell";
import { PriceTag } from "./tag";

function LaktaCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const rtl = readsRtl(locale);
  return (
    <article className="flex flex-col [container-type:inline-size]">
      <div className="relative">
        <StoreLink href={productHref(product)} aria-label={product.name} className="group block">
          <div className="relative aspect-[3/4] overflow-hidden rounded-xl bg-bk-surface-alt lg:rounded-2xl">
            <ProductPhoto
              product={product}
              priority={priority}
              sizes="(min-width:1024px) 25vw, 50vw"
              className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none"
            />
            <CardClip product={product} locale={locale} />
          </div>
          <PriceTag product={product} locale={locale} className={cn("relative z-[1] -mt-[19cqw]", rtl ? "ml-auto -mr-[1cqw]" : "-ml-[1cqw]")} />
        </StoreLink>
        <div className={cn("absolute bottom-[41cqw] z-[2] rounded-full", rtl ? "left-2 lg:left-4" : "right-2 lg:right-4")}>
          <CardBuy product={product} locale={locale} onPhoto />
        </div>
      </div>
      <StoreLink href={productHref(product)} className={cn("flex flex-1 flex-col items-start px-1 pt-1.5 lg:pt-3", rtl ? "text-right [direction:rtl]" : "text-left")}>
        <span className="text-[clamp(1rem,7.2cqw,1.35rem)] font-semibold leading-snug text-pretty">{cardName(product)}</span>
        {unitsLeft(product) === 1 ? (
          <span className="mt-0.5 text-sm font-semibold text-bk-danger">{tell(locale, "قطعة وحدة", "Only one", "تەنها یەک دانە")}</span>
        ) : (
          <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
        )}
      </StoreLink>
    </article>
  );
}

function LaktaHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-7 lg:mb-12", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="font-bk-display text-[5rem] font-normal leading-[1.15] lg:text-[9.5rem]">{heading}</h2>
      {subheading && <p className="text-lg lg:mt-1 lg:text-2xl">{subheading}</p>}
    </div>
  );
}

export const laktaGrid: LookGrid = {
  Card: LaktaCard,
  gridClassName: "grid grid-cols-2 gap-x-3 gap-y-9 lg:grid-cols-4 lg:gap-x-6 lg:gap-y-16 lg:[&:not(:has(>:nth-child(4)))]:grid-cols-3",
  boxClassName: "mx-auto max-w-[92rem]",
  Heading: LaktaHeading,
};
