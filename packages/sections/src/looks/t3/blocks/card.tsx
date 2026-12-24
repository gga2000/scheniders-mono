// Blocks' product card: a painted block with the toy on its face. It sinks
// when pressed. Some are long blocks, placed so that
// every row is full whatever the count.

import type { LookCardProps, LookGrid } from "../../types";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { CardBuy, LookPrice, LowStock, ProductPhoto, productHref } from "../shared";
import { PAINT } from "./paint";

const CSS = `
${PAINT.map((p, i) => `.toy-card:nth-child(5n+${i + 1}){--face:${p.face};--side:${p.side};--letter:${p.ink}}`).join("")}
.toy-card{--bk-primary:#0f1e4a;--bk-on-primary:#fffaf0;background:var(--face);color:var(--letter);box-shadow:0 9px 0 var(--side);transition:translate 140ms ease,box-shadow 140ms ease}
.toy-card:has(a:active){translate:0 7px;box-shadow:0 2px 0 var(--side)}
@media (hover:hover){.toy-card:hover{translate:0 -3px;box-shadow:0 12px 0 var(--side)}}
@media (max-width:767px){.toy-card:is(:nth-child(5n+1),:last-child:nth-child(5n+2),:last-child:nth-child(5n+4)){grid-column:span 2}.toy-card:is(:nth-child(5n+1),:last-child:nth-child(5n+2),:last-child:nth-child(5n+4)) .toy-photo{aspect-ratio:3/2}}
@media (min-width:768px){.toy-card:is(:nth-child(6n+1),:nth-child(6n+6),:last-child:nth-child(6n+2)){grid-column:span 2}.toy-card:last-child:nth-child(6n+5){grid-column:span 3}.toy-card:last-child:is(:nth-child(6n+1),:nth-child(6n+4)){grid-column:span 4}.toy-card .toy-photo{aspect-ratio:auto;height:17rem}}
@media (prefers-reduced-motion:reduce){.toy-card{transition:none}}
`;

function BlocksCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  return (
    <article className={cn("toy-card flex flex-col rounded-[1.4rem] p-2 lg:rounded-[1.8rem] lg:p-3", readsRtl(locale) ? "text-right [direction:rtl]" : "text-left")}>
      <style href="bk-blocks-card" precedence="bk-sections">{CSS}</style>
      <StoreLink href={productHref(product)} aria-label={product.name} className="toy-photo relative block aspect-square overflow-hidden rounded-2xl bg-bk-surface-alt lg:rounded-[1.3rem]">
        <ProductPhoto product={product} priority={priority} sizes="(min-width:1024px) 560px, 100vw" />
      </StoreLink>
      <div className="flex flex-1 flex-col justify-between gap-1.5 px-1.5 pb-1 pt-2.5">
        <StoreLink href={productHref(product)} className="block font-bk-display text-xl font-extrabold leading-tight text-balance lg:text-2xl">
          {cardName(product)}
        </StoreLink>
        <div className="flex items-center justify-between gap-1">
          <div>
            <LookPrice product={product} locale={locale} className="text-lg font-bold" />
            <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
          </div>
          <CardBuy product={product} locale={locale} />
        </div>
      </div>
    </article>
  );
}

function BlocksHeading({ heading, subheading, locale }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className={cn("mb-6 pt-4 lg:mb-10", readsRtl(locale) ? "text-right" : "text-left")}>
      <h2 className="font-bk-display text-[3.6rem] font-extrabold leading-none tracking-tight lg:text-8xl">{heading}</h2>
      {subheading && <p className="mt-2 text-lg font-medium">{subheading}</p>}
    </div>
  );
}

export const blocksGrid: LookGrid = {
  Card: BlocksCard,
  gridClassName: "grid grid-cols-2 gap-x-3 gap-y-6 pb-3 md:grid-cols-4 md:gap-x-5 md:gap-y-9",
  Heading: BlocksHeading,
};
