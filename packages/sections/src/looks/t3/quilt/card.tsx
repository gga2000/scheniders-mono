// Quilt's product card: two patches, the photo and its cloth label, sewn
// side by side. Every second one is turned, so the page reads as a
// checkerboard with no gaps.

import type { LookCardProps, LookGrid } from "../../types";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, LowStock, ProductPhoto, cardLine, productHref } from "../shared";
import { FABRIC_CSS } from "./fabric";

const CSS = `${FABRIC_CSS}
.quilt-pair{--cloth:#f1d58a}
.quilt-pair:nth-child(4n+2){--cloth:#b9c9a8}.quilt-pair:nth-child(4n+3){--cloth:#eec2b5}.quilt-pair:nth-child(4n+4){--cloth:#a9c4dd}
@media (max-width:767px){.quilt-pair:nth-child(even)>:first-child{order:2}}
@media (min-width:768px){.quilt-pair:is(:nth-child(4n+3),:nth-child(4n+4))>:first-child{order:2}}
`;

function QuiltCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const line = cardLine(product);
  return (
    <article className={cn("quilt-pair grid grid-cols-2 text-[#1f2b4d]", readsRtl(locale) ? "text-right [direction:rtl]" : "text-left")}>
      <style href="bk-quilt-card" precedence="bk-sections">{CSS}</style>
      <StoreLink href={productHref(product)} aria-label={product.name} className="patch group relative block aspect-square overflow-hidden bg-bk-surface-alt">
        <ProductPhoto product={product} priority={priority} sizes="(min-width:768px) 25vw, 50vw" className="transition-transform duration-700 group-hover:scale-105 motion-reduce:transition-none" />
      </StoreLink>
      <div className="patch patch-ink flex flex-col p-5 lg:p-8" style={{ backgroundColor: "var(--cloth)" }}>
        <StoreLink href={productHref(product)} className="flex flex-1 flex-col">
          <span className="font-bk-display text-[1.45rem] font-bold leading-[1.4] text-balance lg:text-3xl lg:leading-[1.4]">{cardName(product)}</span>
          {line && <span className="mt-1 hidden text-sm leading-relaxed lg:line-clamp-2">{line}</span>}
          <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
        </StoreLink>
        <div className="flex items-end justify-between gap-1">
          <LookPrice product={product} locale={locale} className="font-bold lg:text-lg" />
          <CardBuy product={product} locale={locale} />
        </div>
      </div>
    </article>
  );
}

function QuiltHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-6 px-2 pt-4", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="font-bk-display text-[2.6rem] font-bold leading-[1.35] lg:text-6xl lg:leading-[1.35]">{heading}</h2>
      {subheading && <p className="mt-1 text-bk-ink-soft">{subheading}</p>}
    </div>
  );
}

export const quiltGrid: LookGrid = {
  Card: QuiltCard,
  gridClassName: "-mx-4 grid grid-cols-1 md:mx-0 md:grid-cols-2",
  Heading: QuiltHeading,
};
