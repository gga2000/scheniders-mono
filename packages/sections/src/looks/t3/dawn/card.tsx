// Dawn's product card: one quiet tile, the same for every product, with a
// white button resting on the photo.

import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { StoreLink } from "../../../helpers/store-context";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { CardBuy, cardLine, LookPrice, LowStock, PHOTO_EDGE, ProductPhoto, productHref } from "../shared";

function DawnCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const line = cardLine(product);
  return (
    <article className={cn("flex flex-col", readsRtl(locale) ? "text-right [direction:rtl]" : "text-left")}>
      <div className="relative">
        <StoreLink href={productHref(product)} aria-label={product.name} className={cn("group relative block aspect-[5/6] overflow-hidden rounded-2xl bg-bk-surface-alt", PHOTO_EDGE)}>
          <ProductPhoto
            product={product}
            priority={priority}
            sizes="(min-width:1024px) 300px, (min-width:768px) 33vw, 50vw"
            className="transition-transform duration-700 group-hover:scale-[1.03] motion-reduce:transition-none"
          />
          <CardClip product={product} locale={locale} />
        </StoreLink>
        <div className="absolute bottom-2.5 end-2.5 z-[1] rounded-full text-[#2b1a14] shadow-[0_1px_8px_rgb(43_26_20/.16)] [--bk-on-primary:#2b1a14] [--bk-primary:#fffaf6]">
          <CardBuy product={product} locale={locale} onPhoto />
        </div>
      </div>
      <StoreLink href={productHref(product)} className="mt-3 flex flex-1 flex-col">
        <span className="font-medium leading-snug text-pretty">{cardName(product)}</span>
        {line && <span className="mt-0.5 line-clamp-1 text-sm text-bk-ink-soft">{line}</span>}
        <LookPrice product={product} locale={locale} className="mt-auto pt-1.5 text-[0.95rem] font-medium" showOff />
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
    </article>
  );
}

function DawnHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-6 lg:mb-9", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="font-bk-display text-[1.9rem] font-semibold leading-tight lg:text-5xl">{heading}</h2>
      {subheading && <p className="mt-1.5 text-bk-ink-soft">{subheading}</p>}
    </div>
  );
}

export const dawnGrid: LookGrid = {
  Card: DawnCard,
  gridClassName: "grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-3 md:gap-x-6 lg:gap-y-14",
  boxClassName: "mx-auto max-w-[80rem]",
  Heading: DawnHeading,
};
