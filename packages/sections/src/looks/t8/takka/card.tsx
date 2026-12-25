// Takka's product card: the back of a phone. The photo has a phone's shape
// and corners, and the camera in its corner is the way to buy.

import type { LookCardProps, LookGrid } from "../../types";
import { StoreLink } from "../../../helpers/store-context";
import { CardClip } from "../../../helpers/clip-mark";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, LowStock, ProductPhoto, productHref } from "../../t3/shared";

function TakkaCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  return (
    <article className={cn("flex flex-col", readsRtl(locale) ? "text-right [direction:rtl]" : "text-left")}>
      <div className="relative">
        <StoreLink href={productHref(product)} aria-label={product.name} className="group relative block aspect-[4/5.7] overflow-hidden rounded-[2.1rem] bg-bk-surface-alt lg:rounded-[2.9rem]">
          <ProductPhoto
            product={product}
            priority={priority}
            sizes="(min-width:1024px) 340px, 50vw"
            className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none"
          />
          <CardClip product={product} locale={locale} />
        </StoreLink>
        <div className="absolute start-2.5 top-2.5 z-[1] rounded-[1.6rem] bg-[#160c12] p-1.5 text-[#fff5f9] shadow-[0_2px_10px_rgb(30_0_15/.35)] [--bk-on-primary:#fff] [--bk-primary:#3a2733] lg:start-3.5 lg:top-3.5">
          <CardBuy product={product} locale={locale} onPhoto />
        </div>
      </div>
      <StoreLink href={productHref(product)} className="mt-3 flex flex-1 flex-col px-2">
        <span className="font-semibold leading-snug text-pretty lg:text-lg">{cardName(product)}</span>
        <LookPrice product={product} locale={locale} className="mt-auto pt-1 font-bk-display text-[1.6rem] font-extrabold leading-tight lg:text-[2.1rem]" showOff />
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
    </article>
  );
}

function TakkaHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-6 lg:mb-10", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="font-bk-display text-[3rem] font-extrabold leading-[1.15] lg:text-8xl lg:leading-[1.15]">{heading}</h2>
      {subheading && <p className="mt-1 text-bk-ink-soft lg:mt-3 lg:text-xl">{subheading}</p>}
    </div>
  );
}

export const takkaGrid: LookGrid = {
  Card: TakkaCard,
  gridClassName: "grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6 lg:gap-y-14",
  boxClassName: "mx-auto max-w-[88rem]",
  Heading: TakkaHeading,
};
