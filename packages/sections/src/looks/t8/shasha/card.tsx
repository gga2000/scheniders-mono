// Shasha's product card: the product is on a laptop. Its photo is the
// screen, and the laptop's own base stands under it.

import type { LookCardProps, LookGrid } from "../../types";
import { StoreLink } from "../../../helpers/store-context";
import { CardClip } from "../../../helpers/clip-mark";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { CardBuy, cardLine, LookPrice, LowStock, ProductPhoto, productHref } from "../../t3/shared";

function ShashaCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const line = cardLine(product);
  return (
    <article className={cn("group flex flex-col", readsRtl(locale) ? "text-right [direction:rtl]" : "text-left")}>
      <div className="relative">
        <div className="rounded-t-[.95rem] bg-[#061048] p-1.5 pb-2.5 lg:rounded-t-[1.4rem] lg:p-2.5 lg:pb-4">
          <StoreLink href={productHref(product)} aria-label={product.name} className="shasha-photo relative block aspect-square overflow-hidden rounded-[.5rem] bg-bk-surface-alt lg:rounded-[.7rem]">
            <ProductPhoto product={product} priority={priority} sizes="(min-width:1024px) 320px, 90vw" className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none" />
            <CardClip product={product} locale={locale} />
          </StoreLink>
        </div>
        <div aria-hidden="true" className="relative -mx-1.5 h-2.5 rounded-b-[.7rem] rounded-t-[.15rem] bg-[linear-gradient(#e9efff,#9db4ff_55%,#4a68e0)] lg:-mx-3 lg:h-4 lg:rounded-b-[1.1rem]">
          <span className="absolute left-1/2 top-0 h-1 w-1/5 -translate-x-1/2 rounded-b-md bg-[#5d78e6] lg:h-1.5" />
        </div>
        <div className="absolute bottom-0 end-1 z-[1] translate-y-[30%] lg:end-3">
          <CardBuy product={product} locale={locale} onPhoto />
        </div>
      </div>
      <StoreLink href={productHref(product)} className="mt-4 flex flex-1 flex-col pe-14 lg:mt-6">
        <span className="font-semibold leading-snug text-pretty lg:text-lg">{cardName(product)}</span>
        {line && <span className="shasha-line mt-1 hidden text-base leading-relaxed text-bk-ink-soft lg:text-lg">{line}</span>}
        <LookPrice product={product} locale={locale} className="mt-auto pt-1 font-bk-display text-[1.45rem] font-black leading-tight lg:text-[1.9rem]" showOff />
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
    </article>
  );
}

function ShashaHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-8 lg:mb-14", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="font-bk-display text-[3.1rem] font-black leading-[1.12] lg:text-[7rem] lg:leading-[1.1]">{heading}</h2>
      {subheading && <p className="mt-2 text-lg text-bk-ink-soft lg:mt-4 lg:text-2xl">{subheading}</p>}
    </div>
  );
}

export const shashaGrid: LookGrid = {
  Card: ShashaCard,
  gridClassName: "shasha-grid grid grid-cols-2 gap-x-5 gap-y-10 px-1.5 lg:grid-cols-4 lg:gap-x-11 lg:gap-y-16 lg:px-3",
  boxClassName: "mx-auto max-w-[88rem]",
  Heading: ShashaHeading,
};
