// Sangeen's product card: a tall photo with the price set large under it,
// the way a tea seller writes it on the tin.

import type { LookCardProps, LookGrid } from "../../types";
import { StoreLink } from "../../../helpers/store-context";
import { CardClip } from "../../../helpers/clip-mark";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { CardBuy, cardLine, LookPrice, LowStock, ProductPhoto, productHref } from "../../t3/shared";

function SangeenCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const line = cardLine(product);
  return (
    <article className={cn("flex flex-col", readsRtl(locale) ? "text-right [direction:rtl]" : "text-left")}>
      <div className="relative">
        <StoreLink href={productHref(product)} aria-label={product.name} className="group relative block aspect-[4/5] overflow-hidden rounded-[1.5rem] bg-bk-surface-alt lg:rounded-[2rem]">
          <ProductPhoto
            product={product}
            priority={priority}
            sizes="(min-width:1024px) 340px, 50vw"
            className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none"
          />
          <CardClip product={product} locale={locale} />
        </StoreLink>
        <div className="absolute bottom-2.5 end-2.5 z-[1] rounded-full text-[#2f0f05] [--bk-on-primary:#2f0f05] [--bk-primary:#fff0d9]">
          <CardBuy product={product} locale={locale} onPhoto />
        </div>
      </div>
      <StoreLink href={productHref(product)} className="mt-3 flex flex-1 flex-col px-1">
        <span className="font-semibold leading-snug text-pretty lg:text-lg">{cardName(product)}</span>
        {line && <span className="mt-0.5 line-clamp-2 text-sm leading-relaxed text-bk-ink-soft lg:text-base">{line}</span>}
        <LookPrice product={product} locale={locale} className="mt-auto pt-2 font-bk-display text-[1.6rem] font-black leading-none lg:text-[2rem]" showOff />
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
    </article>
  );
}

function SangeenHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-6 lg:mb-10", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="font-bk-display text-[2.6rem] font-black leading-tight lg:text-7xl">{heading}</h2>
      {subheading && <p className="mt-1 text-bk-ink-soft lg:mt-3 lg:text-xl">{subheading}</p>}
    </div>
  );
}

export const sangeenGrid: LookGrid = {
  Card: SangeenCard,
  gridClassName: "grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-5 lg:gap-y-14",
  boxClassName: "mx-auto max-w-[88rem]",
  Heading: SangeenHeading,
};
