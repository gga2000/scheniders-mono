// Gallery's product card: a painting on the wall and its label under it.
// The second column hangs lower, the way a salon wall is hung.

import type { LookCardProps, LookGrid } from "../../types";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, LowStock, ProductPhoto, cardLine, productHref } from "../shared";

const CSS = `
@media (max-width:767px){.wall-piece:nth-child(even){margin-top:3.5rem;margin-bottom:-3.5rem}.wall:has(>.wall-piece:nth-child(2)),[data-layer=cards] :has(>.wall-piece:nth-child(2)){padding-bottom:3.5rem}}
@media (min-width:768px){.wall-piece:nth-child(3n+2){margin-top:5rem;margin-bottom:-5rem}[data-layer=cards] :has(>.wall-piece:nth-child(2)){padding-bottom:5rem}}
`;

function GalleryCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const line = cardLine(product);
  return (
    <article className={cn("wall-piece flex flex-col", readsRtl(locale) ? "text-right [direction:rtl]" : "text-left")}>
      <style href="bk-gallery-card" precedence="bk-sections">{CSS}</style>
      <StoreLink href={productHref(product)} aria-label={product.name} className="group relative block aspect-[3/4] overflow-hidden bg-bk-surface-alt">
        <ProductPhoto
          product={product}
          priority={priority}
          sizes="(min-width:1024px) 380px, 50vw"
          className="transition-transform duration-1000 group-hover:scale-[1.05] motion-reduce:transition-none"
        />
      </StoreLink>
      <div className="flex flex-1 flex-col pt-3">
        <StoreLink href={productHref(product)} className="flex flex-1 flex-col">
          <span className="font-bk-display text-2xl font-bold leading-snug text-balance lg:text-3xl">{cardName(product)}</span>
          {line && <span className="mt-0.5 line-clamp-2 text-sm leading-relaxed text-bk-ink-soft">{line}</span>}
        </StoreLink>
        <div className="mt-2 flex items-center justify-between gap-2">
          <div>
            <LookPrice product={product} locale={locale} className="text-base" />
            <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
          </div>
          <CardBuy product={product} locale={locale} />
        </div>
      </div>
    </article>
  );
}

function GalleryHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-9 pt-6 lg:pt-12", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="font-bk-display text-[2.7rem] font-bold leading-[1.25] lg:text-6xl lg:leading-[1.25]">{heading}</h2>
      {subheading && <p className="mt-1 text-bk-ink-soft">{subheading}</p>}
    </div>
  );
}

export const galleryGrid: LookGrid = {
  Card: GalleryCard,
  gridClassName: "wall grid grid-cols-2 gap-x-4 gap-y-9 md:grid-cols-3 md:gap-x-10 md:gap-y-16",
  Heading: GalleryHeading,
};
