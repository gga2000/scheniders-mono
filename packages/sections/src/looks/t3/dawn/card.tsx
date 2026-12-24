// Dawn's product card: the photo does the talking. Every fifth card runs
// the full width of a phone, and a card left alone on the last row does too.

import type { LookCardProps, LookGrid } from "../../types";
import { StoreLink } from "../../../helpers/store-context";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { CardBuy, cardLine, LookPrice, LowStock, ProductPhoto, productHref } from "../shared";

const CSS = `
@media (max-width:767px){
.dawn-card:nth-child(5n+1),.dawn-card:last-child:nth-child(5n+2),.dawn-card:last-child:nth-child(5n+4){grid-column:span 2}
.dawn-card:nth-child(5n+1) .dawn-shot,.dawn-card:last-child:nth-child(5n+2) .dawn-shot,.dawn-card:last-child:nth-child(5n+4) .dawn-shot{aspect-ratio:1/1}
.dawn-card:nth-child(5n+1) .dawn-name{font-size:1.6rem}
}`;

function DawnCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const line = cardLine(product);
  return (
    <article className={cn("dawn-card flex flex-col", readsRtl(locale) ? "text-right [direction:rtl]" : "text-left")}>
      <style href="bk-dawn-card" precedence="bk-sections">{CSS}</style>
      <div className="relative">
        <StoreLink href={productHref(product)} aria-label={product.name} className="dawn-shot group relative block aspect-[4/5] overflow-hidden rounded-bk-card bg-bk-surface-alt">
          <ProductPhoto
            product={product}
            priority={priority}
            sizes="(min-width:1024px) 280px, (min-width:768px) 33vw, 100vw"
            className="transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none"
          />
        </StoreLink>
        <div className="absolute bottom-2 end-2 shadow-[0_6px_20px_rgb(58_24_56/0.18)] rounded-full">
          <CardBuy product={product} locale={locale} />
        </div>
      </div>
      <StoreLink href={productHref(product)} className="mt-3 flex flex-1 flex-col gap-1 px-1">
        <span className="dawn-name text-lg font-medium leading-snug text-pretty">{cardName(product)}</span>
        {line && <span className="line-clamp-2 text-sm leading-relaxed text-bk-ink-soft">{line}</span>}
        <LookPrice product={product} locale={locale} className="mt-auto pt-1 text-base font-semibold" showOff />
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
    </article>
  );
}

function DawnHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-7", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="font-bk-display text-[2.6rem] font-medium leading-tight lg:text-6xl">{heading}</h2>
      {subheading && <p className="mt-1 text-bk-ink-soft">{subheading}</p>}
    </div>
  );
}

export const dawnGrid: LookGrid = {
  Card: DawnCard,
  gridClassName: "grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-3 md:gap-x-5 lg:gap-y-14",
  Heading: DawnHeading,
};
