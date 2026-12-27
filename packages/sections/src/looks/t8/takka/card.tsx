// Takka's product card: the back of a phone. The photo has a phone's shape
// and corners, and the camera in its corner is the way to buy.

import type { LookCardProps, LookGrid } from "../../types";
import { StoreLink } from "../../../helpers/store-context";
import { CardClip } from "../../../helpers/clip-mark";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, LowStock, ProductPhoto, productHref } from "../../t3/shared";
import { bigWords } from "../heading";
import { SHELF } from "../shelf";
import { TAKKA } from "../title";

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
        <span className="text-[length:var(--name,1rem)] font-semibold leading-snug text-pretty lg:text-[length:var(--name,1.125rem)]">{cardName(product)}</span>
        <LookPrice product={product} locale={locale} className="mt-auto pt-1 font-bk-display text-[length:var(--price,1.6rem)] font-extrabold leading-tight lg:text-[length:var(--price,2.1rem)]" showOff />
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
    </article>
  );
}

export const takkaGrid: LookGrid = {
  Card: TakkaCard,
  gridClassName: `${SHELF} gap-x-3 gap-y-8 lg:gap-x-6 lg:gap-y-14`,
  boxClassName: "mx-auto max-w-[86rem]",
  ...bigWords({
    box: "mb-6 lg:mb-10",
    title: "text-[length:min(3rem,var(--phone))] font-extrabold lg:text-[length:min(6rem,var(--wide))]",
    line: "mt-0.5 lg:mt-3 lg:text-xl",
    stretch: TAKKA,
  }),
};
