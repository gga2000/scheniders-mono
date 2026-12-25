// The quiet base every t3 look shares, with these looks' heavier titles on
// the parts they borrow whole (the closing photo, the product's story). Their
// grounds are strong colours, so a price's unit, and the total inside the
// order button, take the full ink. The tile that opens the rest of a long
// list says how many are left in the look's own figures. The sorting pill
// draws its own arrow: the browser's sits on the pill's very edge. On a
// computer the story's edges meet the questions' under it.

import { baseSkin } from "../t3/skin";

const stroke = (to: string) => `linear-gradient(${to},transparent 41%,currentColor 41% 59%,transparent 59%)`;
const SORT = `[data-store-root] [data-catalog-sort]{appearance:none;padding:0 2.4rem 0 1.1rem;background:${stroke("to top right")} right calc(1rem + 6px) center/6px 6px no-repeat,${stroke("to top left")} right 1rem center/6px 6px no-repeat}
[data-store-root] [class*="direction:rtl"] [data-catalog-sort]{padding:0 1.1rem 0 2.4rem;background-position:left 1rem center,left calc(1rem + 6px) center}`;

export const skinOf = (buttonRadius: string, weight: number) => `${baseSkin(buttonRadius)}
[data-store-root]{--look-unit:1}
[data-store-root] button .text-bk-on-primary\\/80{color:var(--bk-on-primary)}
[data-store-root] [data-load-more]{border-radius:1.5rem!important;background:var(--bk-surface-alt)!important;box-shadow:none!important}
[data-store-root] [data-load-more]>span{font-size:.8125rem}
[data-store-root] [data-load-more]>[data-remaining]{font-size:clamp(2.6rem,12vw,3.4rem);font-weight:${weight};line-height:1.1}
[data-store-root] :is([data-photo-ask],[data-product-story]) h2{font-weight:${weight}}
${SORT}
@media (min-width:1024px){[data-store-root] [data-product-story]>div{max-width:76rem}}
`;

/** The closing photo's small line, where it crosses from shade into full sun:
 *  heavier, in a glow of the shade's own colour. */
export const lineInTheSun = (shade: string) => `[data-store-root] [data-photo-ask] p{font-weight:600;text-shadow:0 0 .7em ${shade},0 0 .2em ${shade}}
`;

/** The same tile where the products run from edge to edge: it is part of the
 *  ground they lie on, and the count under them keeps clear of the footer. */
export const moreOnTheGround = `[data-store-root] [data-load-more]{border-radius:0!important;background:none!important}
[data-store-root] [data-shown-of]{padding-bottom:2.5rem}
`;
