// The Lapis look's tracker. The lens lies on the velvet and shows where the
// order is; under it lies the order's receipt. The five steps on the way are
// five coins over the receipt's edge: gold for every step the order has made,
// the largest for the one it is at, blank for those to come. Before a search
// the same paper asks for the phone number, so nothing has to move when the
// answer comes but the word under the glass.

import { on, READS_RTL, ROOT } from "../order-parts";
import { underLens } from "./lens.css";
import { ON_PAPER, onSheet, SHEET } from "./paper";
import { SLIP, STRIP, STRIP_HIGH } from "./table";
import { swept } from "./velvet";

const SECTION = on("track");
const BODY = `${SECTION}>div`;
const ASKING = `${BODY}:has(>form)`;
const FOUND = `${BODY}:not(:has(>form))`;
const STAGE = `${BODY}>[data-order-stage]`;
const WORD = `${STAGE}>h1`;

const FORM = `${BODY}>form`;
const QUESTION = `${FORM}>p`;
const ALONE = `${FORM}>[data-track-alone]`;
/** One line: its name, the space to write in, what is wrong with it. */
const FIELD = `${FORM}>label.block`;
/** The number many shoppers do not have at hand, until they ask for its line. */
const ADD = `${FORM}>[data-track-add]`;

const ORDERS = `${STAGE}+[data-track-orders]`;
/** The page of a phone with several orders: their slips stand over the paper. */
const PILED = `${BODY}:has(>[data-track-orders])`;
const SAYS = `${BODY}>[data-track-says]`;
const ROAD = `${BODY}>[data-road-notice]`;
const STEPS = `${BODY}>[data-track-steps]`;
const STEP = `${STEPS}>li:nth-child(n)`;
/** What happens next, on a computer under the step it belongs to; and the first
 *  words of a paper that shows none. */
const SAID = `${BODY}:has(>[data-track-steps]>[aria-current])>[data-track-says]`;
const FIRST = `${BODY}:not(:has(>[data-track-steps]>[aria-current]))>[data-track-says]`;
/** One order goes by its number, or by its day. */
const NUMBER = `${BODY}>[data-order-number]`;
const LIVE = `${BODY}>[data-tracker-live]`;
const FOR = `${BODY}>[data-track-for]`;
const BAR = `${SECTION} [data-track-bar]`;

const COLUMNS = "display:grid;grid-template-columns:subgrid";
const LABEL = "grid-column:1;padding-inline-end:var(--apart);font-family:var(--bk-font-body);font-size:var(--told);font-weight:500;line-height:1.5";

/** A struck coin in hard light from the upper left: its rim, its ring of beads
 *  and its worn face, over the colour of the metal. */
const coin = (metal: string) => `background:url(/looks/t1/coin.webp) 0 0/100% 100%,${metal}`;

const PRINTED = `
${SECTION}{--o-panel:transparent;--view:calc(100svh - var(--t1-promo,0px) - var(--o-top));--first:3;overflow-x:clip}
${BODY}{position:relative;isolation:isolate}
${BODY}::before{content:"";position:absolute;z-index:-1;${SHEET}}
${BODY}>:not([data-order-stage],form,[data-track-bar]),${FORM}>:not([data-track-bar]){grid-column:var(--on);margin-inline:0;${ON_PAPER}}
${STAGE}{height:auto;overflow:visible}
${underLens(WORD)}
${STAGE}>[data-order-parcel]{display:none}
${SAYS}{grid-row:4;gap:0;padding:0;margin:var(--gap) 0 0}
${SAYS}>p:first-child{font-size:var(--news);font-weight:900;line-height:1.45;text-wrap:pretty}
${SAYS}>p+p{margin-top:.25rem;font-size:var(--told)}
${ROAD}{grid-row:5;margin:1rem 0 0;padding:.75rem 1rem;border-radius:var(--t1-r)}
${NUMBER}{grid-row:6;${COLUMNS};gap:0;align-items:baseline;margin:1.25rem 0 0;padding:1rem 0 0;background:linear-gradient(var(--print) 0 0) 0 0/100% 2px no-repeat}
${NUMBER}>span{${LABEL}}
${NUMBER}>:is(code,strong){grid-column:2/-1;justify-self:start;font-family:var(--bk-font-body);font-size:calc(var(--write) * 1.25);font-weight:700;line-height:1.5}
${NUMBER}>p{grid-column:2/-1;font-size:var(--told);line-height:1.6}
${LIVE},${FOR}{color:var(--bk-ink-faint);font-size:calc(var(--told) * .95)}
${LIVE}{grid-row:7;margin:.875rem 0 0}
${FOR}{grid-row:8;margin:0}
${FOR}>button{color:var(--bk-ink)}
${STEPS}{grid-row:var(--first);display:grid;padding:0}
${STEP}{display:grid;gap:0;min-height:0;margin:0;padding:0;background:none;color:inherit;font-size:var(--told);font-weight:500;line-height:1.35}
${STEP}::before{content:"";width:var(--coin);height:var(--coin);border-radius:50%;${coin("color-mix(in srgb,var(--paper) 88%,var(--print))")};box-shadow:${swept("calc(var(--coin) * .008)", 10, 46)}}
${STEP}[data-reached]::before{${coin("var(--bk-primary)")}}
${STEP}[aria-current]{--coin:var(--large);font-weight:800}
${STEP}>.material-symbols-outlined{z-index:1;color:var(--bk-on-primary);font-size:calc(var(--coin) * .5);font-variation-settings:"wght" 700;text-shadow:.04em .05em 0 color-mix(in srgb,var(--bk-primary) 58%,#fff)}
${ORDERS}{--sheet:var(--paper);grid-row:2;display:flex;gap:.25rem;padding:0;overflow:auto hidden;background:none}
${ORDERS}>button:nth-child(n){flex:1 0 8.25rem;align-content:start;gap:.125rem;min-height:0;padding:.875rem .75rem .625rem;${SHEET};border-radius:0;box-shadow:none;color:var(--bk-ink)}
${ORDERS}>[aria-pressed=false]:nth-child(n){--paper:color-mix(in srgb,var(--sheet) 80%,var(--print))}
${ORDERS}>button>:first-child{font-size:var(--told);line-height:1.35}
${ORDERS}>button>:last-child{flex-direction:column;font-size:calc(var(--told) * .87);line-height:1.4}
${PILED}::before{border-radius:0 0 .25rem .25rem;background:var(--paper)}
${QUESTION}{grid-row:3;margin:0;padding:0;font-size:var(--news);font-weight:900;line-height:1.4}
${ALONE}{grid-row:4;margin:0}
${FIELD}{grid-row:5;${COLUMNS};background:none;box-shadow:none}
${FORM}>label.block+:is(label,button){grid-row:6}
${FIELD}:focus-within{outline:none}
${FIELD}:has([aria-invalid=true]){box-shadow:none}
${FIELD}>span:first-child{${LABEL};margin:0;padding-block:.75rem 0;padding-inline-start:0;color:inherit}
${FIELD}>input{grid-column:2/-1;min-height:3rem;padding-block:.5rem .625rem;border-radius:var(--t1-r) var(--t1-r) 0 0;background:var(--o-field);box-shadow:inset 0 -2px 0 var(--bk-ink);font-size:var(--write)}
${FIELD}>input:focus{outline:3px solid var(--bk-ink);outline-offset:-3px}
${FIELD}>input[aria-invalid=true]{box-shadow:inset 0 -4px 0 var(--bk-danger)}
${FIELD}>[role=alert]:nth-child(n){grid-column:2/-1;padding:.375rem 0 .25rem}
${ADD}{justify-content:flex-start;gap:.375rem;min-height:2.75rem;padding:0;background:none;font-size:var(--told)}
${ADD}>:last-child{order:-1;font-size:1.5rem}
`;

/** The lens keeps its size through the page's states: \`--words\` is what the
 *  first screen leaves the paper. Its handle leaves the screen before it could
 *  cross the coins, so a small lens lies nearer to that side. */
const PHONE = `
@media (max-width:1023px){
${SECTION}{--on:1/-1;--rim:.75rem;--edge:1rem;--pad:calc(var(--rim) + var(--edge));--gap:1rem;--apart:min(1rem,3.4vw);--told:.9375rem;--news:1.25rem;--names:calc(var(--told) * 8);--write:clamp(1rem,4.6vw,1.125rem);--coin:2.5rem;--large:3.25rem;--words:14.5rem;--R:clamp(4.5rem,(var(--view) - ${STRIP_HIGH} - var(--words) - 4.5rem) / 2,42vw)}
${BODY}{grid-template-columns:fit-content(var(--names)) minmax(0,1fr) auto;padding:0 var(--pad)}
${BODY}::before{grid-area:2/1/-1/-1;inset:0 calc(var(--edge) * -1) calc(${STRIP_HIGH} + .75rem)}
${BODY}:not(:has([data-track-bar]))::before{inset-block-end:1.25rem}
${PILED}::before{grid-row-start:3}
${STAGE}{z-index:-2;align-items:center;height:calc(var(--over) + var(--R) * 2 + 4.5rem);margin-inline:calc(var(--pad) * -1);padding-top:calc(var(--over) + .25rem)}
${WORD}{translate:calc(var(--in) * (50vw - min(50vw,max(var(--R) + .75rem,var(--R) * .8 + 3rem))))}
${STEPS}{grid-template-columns:repeat(5,minmax(0,1fr));margin:calc(var(--large) * -.5) calc(var(--edge) * -.75) 0}
${STEP}{grid-template-rows:var(--large) auto;place-content:start center;justify-items:center;row-gap:.375rem;font-size:calc(var(--told) * .87);text-align:center}
${STEP}::before,${STEP}>.material-symbols-outlined{grid-area:1/1;align-self:center}
${STEP}>span:first-child{grid-area:2/1;text-wrap:balance}
${PILED}>[data-track-steps]{margin-top:1rem}
${ORDERS}{margin-inline:calc(var(--edge) * -1)}
${QUESTION},${BODY}:not(:has(>[data-track-steps]))>[data-track-says]{padding-top:1.5rem}
${ASKING}::before{grid-row-end:8;inset-block-end:-1.5rem}
${FIELD}{margin-top:.75rem}
${ADD}{margin-top:.375rem}
${BAR}{grid-area:-2/1/auto/-1;margin:2rem calc(var(--pad) * -1) 0;gap:.5rem;padding:.5rem var(--rim) var(--foot);${STRIP}}
}
`;

/** On a tablet the slip is no wider than one reads a line in one go. */
const TABLET = `
@media (min-width:640px) and (max-width:1023px){
${SECTION}{--rim:max(1.25rem,50vw - 19rem);--edge:1.75rem;--told:1.1875rem;--news:1.625rem;--names:calc(var(--told) * 11.5);--write:1.375rem;--coin:3.5rem;--large:4.5rem;--words:21rem;--R:clamp(7rem,(var(--view) - ${STRIP_HIGH} - var(--words) - 6rem) / 2,17rem)}
}
`;

const COMPUTER = `
@media (min-width:1024px){
${SECTION}{${SLIP};--on:2/5;--pad:0rem;--gap:1.5rem;--lean:.16;--far:calc((100vw - var(--slip)) * (1 - var(--lean)));--apart:1.25rem;--told:clamp(1rem,1.1vw,1.25rem);--news:clamp(1.375rem,1.75vw,2.125rem);--names:min(var(--told) * 11.5,(var(--slip) - var(--edge) * 2) * .41);--write:clamp(1.125rem,1.32vw,1.5rem);--coin:clamp(2.5rem,6.4svh,3.5rem);--large:calc(var(--coin) * 1.35);--R:min(var(--far) * .36,var(--view) * .36,21rem)}
${onSheet("track")}
:is(${ASKING},${FOUND}){grid-template-columns:calc((100% - var(--slip)) * var(--lean) + var(--edge)) fit-content(var(--names)) minmax(0,1fr) auto calc((100% - var(--slip)) * (1 - var(--lean)) + var(--edge));grid-template-rows:minmax(0,1fr) repeat(24,auto) minmax(0,1.3fr);min-height:calc(var(--view) + var(--over));padding:calc(var(--over) + 1rem) 0 clamp(1.25rem,3svh,2.5rem)}
${BODY}::before{grid-area:2/2/26/5;inset:0 calc(var(--edge) * -1)}
${BODY}:not(:has([data-track-bar]))::before{inset-block-end:-1.25rem}
${PILED}::before{grid-row-start:3}
${STAGE}{display:contents}
${WORD}{grid-area:auto/5/auto/auto;position:absolute;inset:calc(var(--over) + var(--view) * .43 - var(--R)) 0 auto;margin:0 auto}
:is(${QUESTION},${FIRST}){padding-top:1.75rem}
${STEPS}{display:contents}
${STEP}{grid-column:var(--on);grid-template-columns:var(--large) minmax(0,1fr);align-items:center;column-gap:calc(var(--edge) - var(--large) * .36);min-height:calc(var(--coin) * 1.12);margin-inline-start:calc(var(--edge) * -1 - var(--large) * .64);font-size:calc(var(--told) * 1.1)}
${STEP}::before,${STEP}>.material-symbols-outlined{grid-area:1/1;justify-self:center}
${STEP}>span:first-child{grid-area:1/2}
${STEP}:first-child{margin-top:.625rem}
${STEP}[aria-current]{min-height:calc(var(--large) * 1.08);font-family:var(--o-face);font-size:var(--news);font-weight:900}
${[1, 2, 3, 4, 5].map((n) => `${STEPS}>li:nth-child(${n}){grid-row:${2 * n + 4}}${BODY}:has(>[data-track-steps]>[aria-current]:nth-child(${n}))>[data-track-says]{grid-row:${2 * n + 5}}`).join("\n")}
${SAYS}{grid-row:3;margin:0}
${SAID}{margin-bottom:.75rem}
${SAID}>p:first-child{font-family:var(--bk-font-body);font-size:calc(var(--told) * 1.15);font-weight:600;line-height:1.6;text-wrap:balance}
${ROAD}{grid-row:16}
${NUMBER}{grid-row:17}
${LIVE}{grid-row:18}
${FOR}{grid-row:19}
${ORDERS}{margin-inline:calc(var(--edge) * -1);padding:0}
${FIELD}{margin-top:1.25rem}
${ADD}{margin-top:.5rem}
${BAR}{grid-area:25/2/auto/5;gap:.5rem;bottom:1.25rem;margin:1.25rem 0;${ON_PAPER}}
${BODY}:has([data-track-bar])::after{content:"";grid-area:25/2/auto/5;align-self:end;position:sticky;bottom:0;z-index:19;height:calc(var(--pill) + 2.25rem);margin-inline:calc(var(--edge) * -1);border-radius:0 0 .25rem .25rem;background:linear-gradient(transparent,var(--paper) 1rem)}
}
`;

/** The lens comes in as it does on the thank-you page. When the answer is there
 *  it stays and the next word slides under its glass, the receipt grows down to
 *  its new end, and the steps made are laid on it one by one. Back at the
 *  question the long receipt is drawn up under the short one. */
const MOVES = `${ROOT}:not([data-bk-motion=reduce])`;
const LAID = `${STEPS.replace(ROOT, MOVES)}>[data-reached]`;
const EASE = "cubic-bezier(.3,.7,.2,1)";
const MOTION = `
${SECTION}{--in:1}
${SECTION}${READS_RTL}{--in:-1}
@media (prefers-reduced-motion:no-preference){
${WORD}{view-transition-name:none;animation:t1l-lens .95s cubic-bezier(.22,.8,.24,1) backwards}
${WORD} .fit:nth-child(n)>span{animation:t1l-word .95s cubic-bezier(.22,.8,.24,1) backwards}
${WORD.replace(BODY, FOUND)} .fit:nth-child(n)>span{animation:t1l-next .6s ${EASE} backwards}
${LAID}::before,${LAID}>.material-symbols-outlined{animation:t1l-lay .45s cubic-bezier(.2,.8,.2,1) backwards}
${[1, 2, 3, 4, 5].map((n) => `${LAID}:nth-child(${n})::before,${LAID}:nth-child(${n})>.material-symbols-outlined{animation-delay:${340 + n * 110}ms}`).join("")}
${BODY}::before{view-transition-name:t1l-paper}
${STEPS}>li{view-transition-name:match-element;view-transition-class:o-words}
::view-transition-group(t1l-paper),::view-transition-group(o-bar){animation-duration:.5s;animation-timing-function:${EASE}}
::view-transition-old(t1l-paper){animation-delay:.3s;animation-duration:.2s;mix-blend-mode:normal}
::view-transition-new(t1l-paper){animation:t1l-grow .5s ${EASE};mix-blend-mode:normal}
html:has([data-dressed=track] form)::view-transition-old(t1l-paper){animation:t1l-drawn .3s ease-out forwards}
html:has([data-dressed=track] form)::view-transition-new(t1l-paper){animation:none}
::view-transition-old(o-bar),::view-transition-new(o-bar){animation-duration:.2s}
::view-transition-new(.o-words){animation-delay:.2s}
}
@keyframes t1l-next{from{transform:translateX(calc(var(--in)*var(--R)*2.2))}}
@keyframes t1l-grow{from{clip-path:inset(-1rem -2rem 50% -2rem)}to{clip-path:inset(-1rem -2rem -2rem -2rem)}}
@keyframes t1l-drawn{from{clip-path:inset(-1rem -2rem -2rem -2rem)}to{clip-path:inset(-1rem -2rem 75% -2rem)}}
`;

export const TRACKER_CSS = `${PRINTED}${PHONE}${TABLET}${COMPUTER}${MOTION}`;
