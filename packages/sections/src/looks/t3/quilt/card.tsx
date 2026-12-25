// Quilt's product card: two patches, the photo and a plain cloth beside
// it. Every second one is turned, so the page reads as a
// checkerboard with no gaps.

import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, LowStock, ProductPhoto, cardLine, productHref } from "../shared";

const CSS = `
.quilt-pair{--cloth:#cfdff0}
.quilt-pair:nth-child(4n+2){--cloth:#f8e6b4}.quilt-pair:nth-child(4n+3){--cloth:#f5d8cd}.quilt-pair:nth-child(4n+4){--cloth:#d6e0cb}
@media (max-width:767px){.quilt-pair:nth-child(even)>:first-child{order:2}}
@media (min-width:768px){.quilt-pair:is(:nth-child(4n+3),:nth-child(4n+4))>:first-child{order:2}}
`;

function QuiltCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const line = cardLine(product);
  return (
    <article className={cn("quilt-pair grid grid-cols-2 text-[#1f2b4d]", readsRtl(locale) ? "text-right [direction:rtl]" : "text-left")}>
      <style href="bk-quilt-card" precedence="bk-sections">{CSS}</style>
      <StoreLink href={productHref(product)} aria-label={product.name} className="group relative block aspect-square overflow-hidden bg-bk-surface-alt">
        <ProductPhoto product={product} priority={priority} sizes="(min-width:768px) 25vw, 50vw" className="transition-transform duration-700 group-hover:scale-105 motion-reduce:transition-none" />
        <CardClip product={product} locale={locale} />
      </StoreLink>
      <div className="flex flex-col p-5 lg:p-8" style={{ backgroundColor: "var(--cloth)" }}>
        <StoreLink href={productHref(product)} className="flex flex-1 flex-col">
          <span className="font-bk-display text-[1.4rem] font-bold leading-[1.45] text-balance lg:text-[1.85rem] lg:leading-[1.4]">{cardName(product)}</span>
          {line && <span className="mt-1 hidden leading-relaxed lg:line-clamp-2">{line}</span>}
          <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
        </StoreLink>
        <div className="flex items-center justify-between gap-1">
          <LookPrice product={product} locale={locale} className="font-semibold lg:text-lg" />
          <CardBuy product={product} locale={locale} />
        </div>
      </div>
    </article>
  );
}

function QuiltHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-6 px-1 pt-6 lg:mb-10 lg:pt-12", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="font-bk-display text-[2.2rem] font-bold leading-[1.35] lg:text-[3.4rem]">{heading}</h2>
      {subheading && <p className="mt-1 text-bk-ink-soft">{subheading}</p>}
    </div>
  );
}

export const quiltGrid: LookGrid = {
  Card: QuiltCard,
  gridClassName: "-mx-4 grid grid-cols-1 md:mx-0 md:grid-cols-2",
  Heading: QuiltHeading,
};
