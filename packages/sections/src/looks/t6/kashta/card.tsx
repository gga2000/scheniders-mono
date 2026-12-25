// Kashta's product card: a tall print with soft corners. In a row every
// second one hangs a little lower, so the shelf reads as pictures from one
// trip and not as a table.

import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { StoreLink } from "../../../helpers/store-context";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, LowStock, ProductPhoto, productHref } from "../../t3/shared";

function KashtaCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const rtl = readsRtl(locale);
  return (
    <article className="flex flex-col [container-type:inline-size]">
      <div className="relative">
        <StoreLink href={productHref(product)} aria-label={product.name} className="group relative block aspect-[3/4] overflow-hidden rounded-[1.4rem] bg-[#e9b48f] lg:rounded-[2rem]">
          <ProductPhoto
            product={product}
            priority={priority}
            sizes="(min-width:1024px) 23vw, 50vw"
            className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none"
          />
          <CardClip product={product} locale={locale} />
        </StoreLink>
        <div className={cn("absolute bottom-2.5 z-[2] rounded-full shadow-[0_6px_16px_rgb(20_8_30/.35)] lg:bottom-4", rtl ? "left-2.5 lg:left-4" : "right-2.5 lg:right-4")}>
          <CardBuy product={product} locale={locale} onPhoto />
        </div>
      </div>
      <StoreLink href={productHref(product)} className={cn("flex flex-col px-1 pt-3 lg:pt-4", rtl ? "items-start text-right [direction:rtl]" : "items-start text-left")}>
        <span className="text-[clamp(1rem,6.6cqw,1.35rem)] font-semibold leading-snug text-pretty">{cardName(product)}</span>
        <LookPrice product={product} locale={locale} className="font-bk-display text-[clamp(1.6rem,12cqw,2.5rem)] font-black leading-tight" showOff />
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
    </article>
  );
}

function KashtaHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-8 lg:mb-14", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="font-bk-display text-[3.6rem] font-black leading-[1.1] lg:text-[7rem]">{heading}</h2>
      {subheading && <p className="mt-2 text-lg lg:mt-4 lg:text-2xl">{subheading}</p>}
    </div>
  );
}

export const kashtaGrid: LookGrid = {
  Card: KashtaCard,
  gridClassName:
    "grid grid-cols-2 gap-x-3 gap-y-8 pb-10 [&>:nth-child(even)]:translate-y-10 [&:not(:has(>:nth-child(2)))]:grid-cols-1 lg:grid-cols-4 lg:gap-x-6 lg:gap-y-14 lg:pb-16 lg:[&>:nth-child(even)]:translate-y-16 lg:[&:not(:has(>:nth-child(4)))]:grid-cols-3",
  boxClassName: "mx-auto w-full max-w-[96rem]",
  Heading: KashtaHeading,
};
