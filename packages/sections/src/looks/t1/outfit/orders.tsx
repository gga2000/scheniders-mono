// The outfit look's cart, checkout, thank-you page and tracker: the pieces
// side by side on the pinks, the words in tomato, and the one tomato bar.

import { ORDERS_CSS } from "../orders.css";
import { ON_TOMATO, TOMATO, TOMATO_WORDS } from "./colours";
import { OutfitStyle, room } from "./skin";
import { lead } from "../title-face";

const ROOT = "[data-store-root]";
const CUT = 'img:is([src*="t1_outfit%2Fp"],[src*="t1_outfit/p"])';

/** Kurdish letters carry marks over and under them, which touch in lines as
 *  close as the Arabic ones. */
const KURDISH = `${ROOT} :is([data-dressed=thanks],[data-dressed=track]):is(:lang(ckb),:lang(ku))`;

/** What was ordered stands clear under the thanks: this look's heavy letters
 *  end in deep tails, and a piece on top of one looks torn. */
const THANKED = `${ROOT} [data-dressed=thanks]>div>[data-order-stage]>h1`;

const CSS = `${ORDERS_CSS}
${ROOT}{--o-top:3.5rem;--o-bar:4.25rem;--o-panel-w:clamp(21.25rem,29vw,32.5rem);--o-panel:var(--bk-surface-alt);--o-title:${TOMATO_WORDS};--o-tile-a:color-mix(in srgb,var(--bk-surface-alt) 48%,var(--t1o-white,#fff));--o-tile-b:var(--bk-surface);--o-field:var(--bk-surface)}
@media (min-width:1024px){${ROOT}{--o-top:4.5rem;--o-bar:5.25rem}}
${ROOT} [data-dressed]{--t1-go:${TOMATO};--t1-on-go:${ON_TOMATO};--line:${lead(1.2)}}
${ROOT} :is([data-dressed=cart],[data-dressed=order]) ${CUT}{object-fit:contain;padding:3%}
${ROOT} [data-empty-pieces]>*{--tile:var(--o-tile-a)}
${ROOT} [data-empty-pieces]>:nth-child(2),${ROOT} [data-empty-pieces="4"]>:nth-child(3){--tile:var(--o-tile-b)}
${ROOT} [data-empty-pieces] .t1o-card-photo:not([data-cut]) img{object-position:50% 25%}
${ROOT} [data-empty-pieces="1"] .t1o-card-photo{aspect-ratio:auto;height:max(18rem,var(--h) - 5.25rem - var(--bar) - var(--text))}
@media (min-width:1024px){
${ROOT} [data-empty-pieces] .t1o-card-photo{aspect-ratio:5/4}
${ROOT} [data-empty-pieces="1"]>*{flex-direction:row}
${ROOT} [data-empty-pieces="1"] .t1o-card-photo{flex:none;width:min(62%,var(--h) * .8);height:auto;aspect-ratio:auto}
${ROOT} [data-empty-pieces="1"] .t1o-card-text{flex:1;height:auto;padding:0 1.75rem 1.5rem}
${ROOT} [data-empty-pieces="1"] .t1o-card-name{-webkit-line-clamp:3;font-size:clamp(1.5rem,2.2vw,2.5rem);font-weight:700}
${ROOT} [data-empty-pieces="1"] .t1o-card-line{height:auto}
${ROOT} [data-empty-pieces="1"] .t1o-card-price{font-size:clamp(2rem,3vw,3.25rem);line-height:1.4}
}
${ROOT} :is([data-dressed=cart],[data-dressed=order]) li img:not(${CUT.slice(3)}){object-position:50% 25%}
${ROOT} :is([data-dressed=thanks],[data-dressed=track]){--line:${lead(0.92)}}
${KURDISH}{--line:${lead(1.08)}}
${ROOT} [data-dressed] [data-order-stage]{${room("m", "50% 100%")}}
${ROOT} [data-dressed=thanks] [data-thanks-pieces] ${CUT}{object-fit:contain}
${THANKED} :not([data-hangs])>.fit:last-child>span>span{margin-bottom:.09em}
@media (min-width:1024px){
${ROOT} [data-dressed] [data-order-stage]{${room("d", "50% 60%")}}
${THANKED} :not([data-hangs])>.fit{--fit-max:calc(var(--free) * .43 / var(--stack))}
${THANKED}:not(:has([data-hangs]))+[data-thanks-pieces]:nth-child(n){--least:50%}
}
`.replace(/\n/g, "");

export function OutfitOrders({ cards }: { cards?: boolean }) {
  return (
    <>
      {cards && <OutfitStyle />}
      <style href="bk-t1_outfit-orders" precedence="bk-sections">
        {CSS}
      </style>
    </>
  );
}
