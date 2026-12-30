// =====================================================================
// The boxes look's menu
// =====================================================================
// Every department stands on its own box, as in the shop, and the box says
// its name. A phone shows them on shelves that fill the screen: two of them
// have a shelf each, more stand two to a shelf, and an odd one out is the
// first and has a shelf to itself. A computer shows them on one shelf.
// =====================================================================

import { card, PAPER, PLANK } from "./cardboard";
import { CUT, PRINT, SHOES } from "./order-box";

const ROOMS = ".t1-head .t1-menu-rooms";
const WORD = ".t1-head .t1-menu-word";
const PHOTO = ".t1-head .t1-menu-photo";

/** Two boxes to a shelf. */
const MANY = `${ROOMS}:has(>:nth-child(3))`;
/** The odd one out, on a shelf of its own. */
const ALONE = ":first-child:nth-last-child(odd)";

export const MENU_CSS = `
${ROOMS}{--rows:var(--n);--least:10rem;--most:22rem;--plank:.625rem;flex:1 0 calc(var(--rows)*var(--least));max-height:calc(var(--rows)*var(--most));grid-auto-rows:minmax(var(--least),1fr)}
${ROOMS} li{--face:var(--bk-accent);container-type:inline-size;position:relative;padding:.375rem 1rem var(--plank)}
${ROOMS} li:nth-child(even){--face:var(--bk-primary)}
${ROOMS} li::after{${PLANK}}
${ROOMS} a{flex-direction:column;align-items:stretch}
${WORD}{--band:clamp(5rem,13svh,8rem);--fit-max:min(4.25rem,(var(--band) - 3rem)/var(--stack)/1.16);position:relative;z-index:1;isolation:isolate;order:1;flex:none;height:var(--band);padding:1.875rem 1.25rem .625rem;${card("front")};color:var(--bk-ink)}
${WORD}:only-child{margin-top:auto}
${WORD}::before{content:"";position:absolute;inset:0 -.5% auto;height:1.25rem;${card("lid")};border-radius:3px}
${WORD}::after{content:"";position:absolute;inset:1.75rem .5rem .5rem;z-index:-1;${PAPER}}
${PHOTO}{flex:1;width:auto;height:auto;min-height:0;max-height:100cqw;margin-top:auto;overflow:visible;background:none}
${PHOTO}[data-wide]{max-height:calc(100cqw * 560 / 900)}
${PHOTO} ${CUT}{${SHOES};translate:0 4%}
${PHOTO} ${PRINT}{width:auto!important;aspect-ratio:1;margin-inline:auto;border:.25rem solid var(--bk-surface-alt);border-bottom:0}
.t1-head .t1-menu-links:lang(ar) .font-bk-display{font-weight:600}
@media (max-width:1023px){
${MANY}{--rows:calc((var(--n) + 1)/2);grid-template-columns:repeat(2,minmax(0,1fr))}
${MANY}:has(>:nth-child(even):last-child){--rows:calc(var(--n)/2)}
${MANY}>${ALONE}{grid-column:1/-1}
.t1-head [data-few]+.t1-menu-links:lang(ar) a{font-weight:600}
${ROOMS}:has(>:nth-child(2))+.t1-menu-links{display:flex;flex-wrap:wrap;gap:0 1.625rem;padding:.75rem 1rem 0}
${ROOMS}:has(>:nth-child(2))+.t1-menu-links a{min-height:2.75rem;padding:0;font:700 1.25rem var(--bk-font-body),sans-serif}
}
@media (max-width:639px){
${MANY}{--least:10.5rem;--most:18rem}
${MANY}>${ALONE} .t1-menu-word{--band:clamp(4.75rem,11svh,7rem)}
${MANY}>:not(${ALONE}){padding-inline:.5rem}
${MANY}>:not(${ALONE}) .t1-menu-word{--band:4.75rem;--fit-max:min(1.75rem,(var(--band) - 2.75rem)/var(--stack)/1.16);padding-inline:.875rem}
}
@media (min-width:640px) and (max-width:1023px){
${ROOMS}{--least:12rem;--most:30rem}
}
@media (min-width:1024px){
.t1-head .t1-menu{padding-bottom:1rem;background:linear-gradient(#fff,var(--bk-surface-alt) 24%,color-mix(in srgb,var(--bk-surface-alt) 80%,var(--bk-ink))) 50% 100%/100% 1rem no-repeat,var(--menu)}
${ROOMS}{max-height:none;grid-auto-rows:auto;gap:1.25rem;padding:0 2rem}
${ROOMS} li{padding:0}
${ROOMS} li::after{content:none}
${WORD}{--band:clamp(8.5rem,24svh,12rem);--fit-max:min(5rem,(var(--band) - 4.625rem)/var(--stack)/1.16);padding:2.75rem 2.25rem 1.125rem}
${WORD}::before{height:1.875rem}
${WORD}::after{inset:2.75rem 1.125rem 1.125rem}
${PHOTO}:nth-child(n){flex:none;height:min(38svh,22rem);max-height:none}
${PHOTO} ${PRINT}{width:min(100%,24rem)!important;aspect-ratio:auto;border-width:.5rem}
}
`;
