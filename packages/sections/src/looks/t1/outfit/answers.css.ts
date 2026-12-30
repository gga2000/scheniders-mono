// The outfit look's thank-you page and tracker. On a phone the thanks are a
// poster: the word across the wall, the outfit under it, and beside the outfit
// what the shopper has to read. Everything after that is on the cloth. On a
// computer the wall runs behind the whole page and the cloth hangs in the
// corner one reads from, as high as its words.

import { on } from "../order-parts";
import { lead } from "../title-face";
import { CLOTH, ON_CLOTH, ON_WALL } from "./cloth";
import { room } from "./skin";
import { PRINTS, TALL } from "./worn.css";

const IN_ROOM = on("thanks", "track");
const PAGE = `${IN_ROOM}>div`;
const STAGE = `${PAGE}>[data-order-stage]`;
const THANKS = `${on("thanks")}>div`;
const WORN = `${THANKS}>[data-order-stage]>[data-worn]`;

/** What is read first: the step that is left, and once it is done, that the
 *  order arrived. The card with the shop's own number is too long to stand
 *  beside anything. */
const CHECKING = ":has(>:is([data-self-confirm=open],[data-self-confirm=waiting]))";
const SAYING = ":has(>[data-thanks-said]:not([data-testid]))";
/** One outfit or one photo from the title to the floor leaves half of the wall
 *  for those words. */
const POSTER = `${THANKS}:has(>[data-order-stage]>:is(${TALL},${PRINTS}[data-count="1"])):is(${CHECKING},${SAYING})`;
const CHECK = `${POSTER}>:is([data-self-confirm=open],[data-self-confirm=waiting])`;
const SAID = `${POSTER}:not(${CHECKING})>[data-thanks-said]`;

/** Kurdish letters carry marks over and under them, which touch in lines as
 *  close as the Arabic ones. */
const KURDISH = `${IN_ROOM}:is(:lang(ckb),:lang(ku))`;

export const ANSWERS_CSS = `
${IN_ROOM}{--line:${lead(0.92)}}
${KURDISH}{--line:${lead(1.08)}}
${PAGE}{position:relative;isolation:isolate}
${PAGE}>:not([data-order-stage]){${ON_CLOTH}}
${STAGE}>[data-thanks-pieces]{display:none}
${STAGE}>h1 :not([data-hangs])>.fit:last-child>span>span{margin-bottom:.09em}
${WORN}{flex:1;margin:.5rem 0 .75rem}
${THANKS}>[data-order-stage]>${PRINTS}{margin-block:.5rem 0}
${THANKS}>[data-self-confirm=open]>p:last-child{display:none}
${on("track")}>div>[data-track-orders]>[aria-pressed=true],${on("track")}>div>[data-track-steps]>[aria-current]{background:var(--on);color:var(--bk-secondary)}
@media (max-width:1023px){
${on("thanks")}:has([data-self-confirm=open]){--free:clamp(19rem,100svh - var(--t1-promo,0px) - var(--o-top) - var(--bar) - 14.5rem,42rem)}
${PAGE}{${CLOTH}}
${STAGE}{${room("m", "50% 100%")}}
${POSTER}::before{content:"";grid-area:1/1/2/-1;z-index:-1;${room("m", "50% 100%")}}
${POSTER}>[data-order-stage]{--told:15rem;grid-row:1;height:max(100svh - var(--t1-promo,0px) - var(--o-top) + var(--over),var(--over) + 58vw + var(--told) + var(--bar));padding-bottom:var(--bar);background:none}
${POSTER}${CHECKING}>[data-order-stage]{--told:21rem}
${POSTER}>[data-order-stage]>h1{padding-top:11vw}
${POSTER}>[data-order-stage]>[data-worn]{align-self:flex-end;width:54%}
${POSTER}>[data-order-stage]>${PRINTS}{width:50%}
${CHECK},${SAID}{${ON_WALL};grid-row:1;align-self:end;z-index:21;margin-top:calc(var(--over) + 58vw);padding-top:0}
${SAID}{width:50%;margin-inline:0;padding-inline:var(--pad) .25rem;margin-bottom:calc(var(--bar) + 1.5rem)}
${SAID} [data-order-number]{grid-template-columns:minmax(0,1fr)}
${SAID} [data-order-number]>code{font-size:min(1.625rem,6vw)}
${SAID} [data-order-number]>button{justify-self:start;text-align:start}
${POSTER}>[data-self-confirm=waiting]{width:50%;margin-bottom:calc(var(--bar) + 1.5rem);margin-inline-end:0}
${POSTER}>[data-self-confirm=open]{grid-template-columns:repeat(2,minmax(0,1fr))}
${POSTER}>[data-self-confirm=open]>:is(h2,dl,a,p){grid-column:1;margin-inline-end:0}
${POSTER}>[data-self-confirm=open]>h2{font-size:1.375rem;line-height:1.35}
${POSTER}>[data-self-confirm=open]>dl{grid-row:2;margin-bottom:.25rem}
${POSTER}>[data-self-confirm=open]>dl>div{display:block;padding:.375rem 0}
${POSTER}>[data-self-confirm=open]>dl>div:first-child dd{font-size:min(1.375rem,5.4vw)}
${POSTER}>[data-self-confirm=open]>a{grid-row:3;justify-self:start;margin-block:0 .5rem}
}
@media (min-width:1024px){
${PAGE}{grid-template-rows:minmax(calc(var(--over) + 1.5rem),1fr) repeat(24,auto) auto}
${PAGE}::after{content:"";grid-area:1/1/2/3}
${PAGE}::before{content:"";position:absolute;z-index:-1;grid-area:2/1/-1/3;inset:0;${CLOTH}}
${STAGE}{z-index:-2;overflow:visible}
${STAGE}::before{content:"";position:absolute;z-index:-1;inset:0;inset-inline-start:calc(var(--o-panel-w) * -1);${room("d", "50% 60%")}}
${STAGE}+*{padding-top:1.5rem}
${THANKS}>:is([data-recap-style],[data-steps-style]){padding-top:clamp(1rem,2.2vh,2rem)}
${THANKS}>div:last-child>:last-child{margin-block:clamp(.5rem,1.2vh,1.25rem) calc(clamp(.375rem,1vh,1.25rem) + var(--t1-promo,0px))}
${STAGE}+a[data-self-confirm=done]{margin-top:1.5rem}
${STAGE}+[data-track-orders]{margin-top:0}
${on("track")}>div:has(>form){grid-template-rows:minmax(calc(var(--over) + 1.5rem),1fr) repeat(24,auto) auto}
${on("track")} form>p{padding-top:1.5rem}
${on("track")} form>p+*{align-self:auto}
${on("track")}>div>[data-track-for]{margin-bottom:calc(1.25rem + var(--t1-promo,0px))}
${STAGE}:has(>[data-order-parcel])>h1{padding-top:calc(var(--free) * .17)}
${STAGE}:has(>[data-order-parcel])>h1 :not([data-hangs])>.fit{--fit-max:calc(var(--free) * .42 / var(--stack))}
${THANKS}>[data-order-stage]:has(>[data-worn]){display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr) minmax(0,.64fr)}
${THANKS}>[data-order-stage]:has(>[data-worn]:not(${TALL.slice("[data-worn]".length)})){grid-template-columns:repeat(2,minmax(0,1fr))}
${THANKS}>[data-order-stage]>h1{align-self:center;padding:0 clamp(.75rem,1.4vw,1.5rem)}
${WORN}{margin:.75rem 0 calc(1.75rem + var(--t1-promo,0px))}
${THANKS}>[data-order-stage]>${PRINTS}{margin:0}
}
@media (min-width:1024px) and (max-height:62rem){
${PAGE}{grid-template-rows:minmax(calc(var(--over) + 1rem),1fr) repeat(24,auto) auto}
${STAGE}+*{padding-top:1.125rem}
${THANKS} h2{font-size:1.25rem}
${THANKS} .divide-dashed .justify-between{padding-block:0}
${THANKS} ol>li p+p{line-height:1.5}
${THANKS} [data-order-number]{margin-top:.25rem}
}
`;
