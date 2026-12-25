// Ghurza's product card: the photo stretched in a real wooden hoop, the
// hoop hanging on the page like finished work on a wall.

import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { StoreLink } from "../../../helpers/store-context";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, LowStock, ProductPhoto, productHref } from "../../t3/shared";
import { Hoop } from "./hoop";

function GhurzaCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  return (
    <article className="flex flex-col text-center">
      <div className="relative">
        <Hoop>
          <StoreLink href={productHref(product)} aria-label={product.name} className="group absolute inset-0 block">
            <ProductPhoto
              product={product}
              priority={priority}
              sizes="(min-width:1024px) 340px, 46vw"
              className="transition-transform duration-700 group-hover:scale-[1.05] motion-reduce:transition-none"
            />
            <CardClip product={product} locale={locale} />
          </StoreLink>
        </Hoop>
        <div className="absolute bottom-0 end-0 z-[2] rounded-full text-[#fffdf7] shadow-[2px_4px_8px_rgb(40_30_18/.35)] [--bk-on-primary:#fffdf7] [--bk-primary:#06303b]">
          <CardBuy product={product} locale={locale} onPhoto />
        </div>
      </div>
      <StoreLink href={productHref(product)} className={cn("mt-4 flex flex-1 flex-col items-center px-1 lg:mt-7", readsRtl(locale) && "[direction:rtl]")}>
        <span className="font-semibold leading-snug text-balance lg:text-xl">{cardName(product)}</span>
        <LookPrice product={product} locale={locale} className="mt-1 justify-center font-bk-display text-[1.45rem] font-extrabold leading-tight lg:text-[2rem]" showOff />
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
    </article>
  );
}

function GhurzaHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-10 lg:mb-20", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="font-bk-display text-[2.6rem] font-extrabold leading-tight lg:text-7xl">{heading}</h2>
      {subheading && <p className="mt-1 text-lg text-bk-ink-soft lg:mt-3 lg:text-2xl">{subheading}</p>}
    </div>
  );
}

export const ghurzaGrid: LookGrid = {
  Card: GhurzaCard,
  // Every other hoop hangs a little lower.
  gridClassName:
    "grid grid-cols-2 gap-x-4 gap-y-12 pb-8 max-md:[&>:nth-child(even)]:translate-y-8 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-12 lg:gap-y-20 lg:[&>:nth-child(even)]:translate-y-10",
  boxClassName: "mx-auto max-w-[88rem]",
  Heading: GhurzaHeading,
};
