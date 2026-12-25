// Khusla's product card. The photos of a row lie edge to edge and are cut
// along one wave, over and under, so a row of products flows like a lock of
// hair. The add button sits on the wave like a clip, the name under it.

import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, LowStock, productHref } from "../../t3/shared";
import { CardPhoto } from "../card-photo";
import { shelfWords } from "../shelf-words";
import { lockOf } from "./wave";

function KhuslaCard({ product, locale, index, priority, lowStockThreshold }: LookCardProps) {
  return (
    <article className="flex flex-col items-center text-center [container-type:inline-size]">
      <StoreLink
        href={productHref(product)}
        aria-label={product.name}
        className="group relative block aspect-[4/5] w-full overflow-hidden bg-bk-surface-alt [mask-size:100%_100%]"
        style={{ maskImage: lockOf(index), WebkitMaskImage: lockOf(index), WebkitMaskSize: "100% 100%" }}
      >
        <CardPhoto
          product={product}
          priority={priority}
          sizes="(min-width:1024px) 25vw, 50vw"
          className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none"
        />
        <CardClip product={product} locale={locale} />
      </StoreLink>
      <div className="relative z-[1] -mt-[calc(5cqw+1.4rem)] rounded-full shadow-[0_6px_16px_rgb(44_20_10/.3)]">
        <CardBuy product={product} locale={locale} onPhoto />
      </div>
      <StoreLink href={productHref(product)} className="flex w-full flex-col items-center px-3 pt-2.5 lg:pt-4">
        <span className={cn("text-[clamp(1rem,6cqw,1.35rem)] font-bold leading-snug text-balance", readsRtl(locale) && "[direction:rtl]")}>{cardName(product)}</span>
        <LookPrice product={product} locale={locale} className="mt-0.5 justify-center font-bk-display text-[clamp(1.4rem,10cqw,2.1rem)] font-black leading-snug" showOff />
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
    </article>
  );
}

export const khuslaGrid: LookGrid = {
  Card: KhuslaCard,
  // One or two products stand in the middle, under the heading.
  gridClassName:
    "grid grid-cols-2 gap-x-[3px] gap-y-10 max-lg:[&:has(>:only-child)]:grid-cols-1 lg:grid-cols-4 lg:gap-y-16 lg:justify-center lg:[&:has(>:only-child)]:grid-cols-[calc(100%/3)] lg:[&:has(>:first-child:nth-last-child(2))]:grid-cols-[repeat(2,calc(100%/3))] lg:[&:has(>:first-child:nth-last-child(3))]:grid-cols-3",
  boxClassName: "w-full",
  ...shelfWords({
    centred: true,
    box: "mb-9 px-5 lg:mb-14",
    title: "break-words text-balance font-bk-display text-[3.4rem] font-black leading-[1.25] text-bk-primary lg:text-[7rem]",
    line: "mt-1 text-lg font-medium lg:mt-2 lg:text-2xl",
  }),
};
