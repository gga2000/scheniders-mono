// =====================================================================
// The Lapis look's menu
// =====================================================================
// The tray a jeweller pulls out of the counter: every department is a place
// sunk into the velvet, and one of its pieces lies in it. On a phone the places
// fill the screen. Three of them lie one under the other, the piece beside the
// word; more lie two to a row, the piece over the word, and an odd one out is
// the first and has a row to itself. A computer shows them side by side.
// =====================================================================

import { CUT_OUT, WALL, WELL } from "./velvet";

const ROOMS = ".t1-head .t1-menu-rooms";
const WORD = ".t1-head .t1-menu-word";
const PHOTO = ".t1-head .t1-menu-photo";

/** Two places to a row. */
const MANY = `${ROOMS}:has(>:nth-child(4))`;
/** The odd one out, in a row of its own. */
const ALONE = ":first-child:nth-last-child(odd)";
/** The places with the piece over the word. */
const over = (part: string) => [`${ROOMS}[data-few]>li>${part}`, `${MANY}>li:not(${ALONE})>${part}`].join();

export const MENU_CSS = `
.t1-head .t1-menu{--rib:.5rem;--deep:.4375rem}
.t1-head .t1-menu-scrim{background:color-mix(in srgb,var(--shade) 60%,transparent)}
${ROOMS}{--rows:var(--n);--least:8.5rem;--most:21rem;gap:var(--rib);padding:.25rem var(--rib) 0;flex:1 0 calc(var(--rows)*(var(--least) + var(--rib)));max-height:calc(var(--rows)*(var(--most) + var(--rib)));grid-auto-rows:minmax(var(--least),1fr)}
${ROOMS} a{position:relative;isolation:isolate;overflow:hidden;${WELL}}
${ROOMS} a::after{${WALL}}
${WORD}{color:var(--bk-primary-display,var(--bk-primary));font-weight:900}
${PHOTO}{width:47%;background:none}
${PHOTO} img${CUT_OUT}{inset:7% 3% 3%!important;width:94%!important;height:90%!important;object-fit:contain}
@media (max-width:1023px){
${over("a")}{flex-direction:column-reverse;align-items:stretch}
${over("a>.t1-menu-photo")}{flex:1;width:auto;height:auto;min-height:0}
${over("a>.t1-menu-word")}{flex:none;padding:0 1rem .75rem}
${over("a>.t1-menu-word:only-child")}{margin-block:auto}
${MANY}{--rows:calc((var(--n) + 1)/2);--least:9.25rem;--most:20rem;grid-template-columns:repeat(2,minmax(0,1fr))}
${MANY}:has(>:nth-child(even):last-child){--rows:calc(var(--n)/2)}
${MANY}>${ALONE}{grid-column:1/-1}
${MANY}>li:not(${ALONE}) .t1-menu-word{--fit-max:min(2.25rem,3.25rem/var(--stack)/1.16)}
${ROOMS}:has(>:nth-child(2))+.t1-menu-links{display:flex;flex-wrap:wrap;gap:0 1.625rem;padding:.75rem 1rem 0}
${ROOMS}:has(>:nth-child(2))+.t1-menu-links a{min-height:2.75rem;padding:0;font:600 1.125rem var(--bk-font-body),sans-serif}
}
@media (min-width:640px) and (max-width:1023px){
${ROOMS}{--least:12rem;--most:30rem}
${MANY}{--least:12rem;--most:24rem}
${MANY}>li:not(${ALONE}) .t1-menu-word{--fit-max:min(3.5rem,5rem/var(--stack)/1.16);padding:0 1.5rem 1rem}
}
@media (min-width:1024px){
.t1-head .t1-menu{--rib:clamp(.75rem,1.05vw,1.5rem);--deep:clamp(.5rem,.95vw,1.375rem)}
${ROOMS}{max-height:none;grid-auto-rows:auto;padding:0;padding-block-end:var(--rib);padding-inline-start:var(--rib)}
${PHOTO}{width:auto;height:min(40svh,24rem)}
${PHOTO} img${CUT_OUT}{inset:8% 4% 4%!important;width:92%!important;height:88%!important}
${WORD}{--fit-max:min(3rem,5rem/var(--stack)/1.16);height:auto;padding:.5rem 1.5rem 1rem}
}
`;
