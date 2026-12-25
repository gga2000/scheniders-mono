// One product on a t5 shelf: its photo with the way to buy it, its name and
// its price. The whole card opens the product. Each look sets the shape, and
// one fact about the thing: a case's width, a frame's numbers, a weight.
// Server-safe.

import type { ReactNode } from "react";
import { CardClip } from "../../helpers/clip-mark";
import { souqString } from "../../helpers/souq-strings";
import { StoreLink } from "../../helpers/store-context";
import { CardAction } from "../t4/shell/card-action";
import { Photo } from "../t4/shell/photo";
import { Price } from "../t4/shell/price";
import { toTile } from "../t4/shell/product-tile";
import type { LookCardProps } from "../types";
import { ownPhoto } from "./scene";
import { ShelfStyle, WIDE_ON_COMPUTER } from "./shelf";

const CARD_CSS = `
.bk-c5{position:relative;display:flex;flex-direction:column;min-width:0;height:100%}
.bk-c5-top{position:relative;flex:var(--fill,0) 1 auto;min-height:0}
.bk-c5-shot{position:relative;display:block;overflow:hidden;width:100%;height:100%;aspect-ratio:var(--shot,var(--shot-one));border-radius:var(--round-shot,0);background:var(--bk-surface-alt)}
.bk-c5-shot img{transition:transform .7s cubic-bezier(.2,.8,.2,1)}
.bk-c5-letter{position:absolute;inset:0;display:grid;place-items:center;font-family:var(--bk-font-display);font-weight:var(--t4-head,800);font-size:4rem;opacity:.35}
.bk-c5-words{display:flex;justify-content:space-between;align-items:flex-start;gap:.6rem;padding-top:.75rem}
.bk-c5-words>div:first-child{min-width:0;flex:1}
.bk-c5 h3{font-weight:600;font-size:1rem;line-height:1.5;text-wrap:pretty;overflow-wrap:anywhere}
.bk-c5 h3 a::after{content:"";position:absolute;inset:0}
.bk-c5-price{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 .45rem;font-weight:700;font-size:1.0625rem;line-height:1.55}
.bk-c5-price small{font-size:.72em;font-weight:600}
.bk-c5-price s{font-size:.8em;font-weight:500;opacity:.7}
.bk-c5-low{font-size:.8125rem;font-weight:700;color:var(--bk-danger)}
.bk-c5-act{position:absolute;z-index:1;bottom:var(--act,.6rem);inset-inline-end:var(--act,.6rem)}
.bk-c5-act>a,.bk-c5-act-out{display:inline-flex;align-items:center;min-height:2.75rem;padding-inline:1rem;border-radius:var(--round-act,99px);background:var(--bk-primary);color:var(--bk-on-primary);font-weight:700;font-size:.9375rem}
.bk-c5-act :is([data-catalog-add],[data-catalog-stepper],[data-catalog-stepper] button){border-radius:var(--round-act,99px)}
.bk-c5-act :is([data-catalog-add],[data-catalog-stepper]){box-shadow:0 0 0 1px rgb(0 0 0/.07),0 3px 12px rgb(0 0 0/.2)}
.bk-c5[data-gone] .bk-c5-shot img{opacity:.5}
@media (hover:hover){.bk-c5:hover .bk-c5-shot img{transform:scale(1.04)}}
@media (min-width:700px){
.bk-c5 h3{font-size:1.0625rem}
.bk-g5-fives>${WIDE_ON_COMPUTER} h3{font-size:1.375rem}
}
@media (prefers-reduced-motion:reduce){.bk-c5-shot img{transition:none}}
`;

interface CardProps extends LookCardProps {
  /** Hung on the photo. */
  mark?: ReactNode;
  /** Beside the name. */
  side?: ReactNode;
  /** Under the price. */
  note?: ReactNode;
}

export function Card5({ product, locale, index, priority, lowStockThreshold, mark, side, note }: CardProps) {
  const tile = toTile(product);
  const low = lowStockThreshold !== undefined && tile.left > 0 && tile.left <= lowStockThreshold;
  return (
    <article className="bk-c5" data-gone={tile.left === 0 || undefined} data-own={!tile.image || ownPhoto(tile.image) !== "" || undefined}>
      <ShelfStyle />
      <style href="bk-t5-card" precedence="bk-sections">
        {CARD_CSS}
      </style>
      <div className="bk-c5-top">
        <div className="bk-c5-shot">
          {tile.image ? (
            <Photo
              src={tile.image}
              alt=""
              priority={priority}
              sizes={index % 5 === 0 ? "(max-width: 699px) 94vw, 38rem" : "(max-width: 699px) 47vw, 19rem"}
            />
          ) : (
            <span className="bk-c5-letter" aria-hidden="true">
              {tile.name.charAt(0)}
            </span>
          )}
          <CardClip product={product} locale={locale} />
        </div>
        {mark}
        <CardAction product={product} tile={tile} locale={locale} className="bk-c5-act" />
      </div>
      <div className="bk-c5-words">
        <div>
          <h3>
            <StoreLink href={tile.href}>{tile.name}</StoreLink>
          </h3>
          <Price price={tile.price} compareAt={tile.compareAt} locale={locale} className="bk-c5-price" />
          {low && <p className="bk-c5-low">{souqString("left", locale, { count: tile.left })}</p>}
          {note}
        </div>
        {side}
      </div>
    </article>
  );
}
