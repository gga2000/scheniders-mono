// Qardeela's product card: the photo is already a present, with a satin bow
// tied over its top edge. The name and the price stand under its middle.

import Image from "next/image";
import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, LowStock, productHref } from "../../t3/shared";
import { CardPhoto } from "../card-photo";
import { shelfWords } from "../shelf-words";

function QardeelaCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const rtl = readsRtl(locale);
  return (
    <article className="flex flex-col text-center [container-type:inline-size]">
      <div className="relative">
        <StoreLink href={productHref(product)} aria-label={product.name} className="group relative block aspect-[4/5] overflow-hidden rounded-[1.1rem] bg-bk-surface-alt lg:rounded-[1.5rem]">
          <CardPhoto
            product={product}
            priority={priority}
            sizes="(min-width:1024px) 23vw, 50vw"
            className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none"
          />
          <CardClip product={product} locale={locale} />
        </StoreLink>
        <Image
          src="/example-products/looks/t9_qardeela/bow.webp"
          alt=""
          width={720}
          height={612}
          sizes="(min-width:1024px) 8vw, 72px"
          draggable={false}
          className="pointer-events-none absolute left-1/2 top-0 h-auto w-[40cqw] max-w-[8rem] -translate-x-1/2 -translate-y-[36%] drop-shadow-[0_5px_6px_rgb(0_30_18/.4)]"
        />
        <div className={cn("absolute bottom-3 z-[2] lg:bottom-4", rtl ? "left-3 lg:left-4" : "right-3 lg:right-4")}>
          <CardBuy product={product} locale={locale} onPhoto />
        </div>
      </div>
      <StoreLink href={productHref(product)} className={cn("flex flex-col items-center px-1 pt-3.5 lg:pt-5", rtl && "[direction:rtl]")}>
        <span className="text-balance text-[clamp(1.05rem,7cqw,1.5rem)] font-semibold leading-snug">{cardName(product)}</span>
        <LookPrice product={product} locale={locale} className="mt-0.5 justify-center font-bk-display text-[clamp(1.4rem,12cqw,2.4rem)] font-black leading-[1.2] text-bk-primary" />
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
    </article>
  );
}

export const qardeelaGrid: LookGrid = {
  Card: QardeelaCard,
  // One or two products stand in the middle, under the heading.
  gridClassName:
    "grid grid-cols-2 gap-x-3.5 gap-y-14 pt-7 max-lg:[&:has(>:only-child)]:grid-cols-1 lg:grid-cols-4 lg:gap-x-7 lg:gap-y-24 lg:pt-12 lg:justify-center lg:[&:has(>:only-child)]:grid-cols-[calc(100%/3)] lg:[&:has(>:first-child:nth-last-child(2))]:grid-cols-[repeat(2,calc(100%/3))] lg:[&:has(>:first-child:nth-last-child(3))]:grid-cols-3",
  boxClassName: "mx-auto w-full max-w-[96rem]",
  ...shelfWords({
    centred: true,
    box: "mb-7 lg:mb-12",
    title: "break-words text-balance font-bk-display text-[3.6rem] font-black leading-[1.15] text-bk-primary lg:text-[8rem]",
    line: "mt-1 text-lg font-medium lg:mt-3 lg:text-2xl",
  }),
};
