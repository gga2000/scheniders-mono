// The tracker: the pitch from where the shopper stands, with the goal at its
// far end. Each step of the order is a mown band and the last one is the goal;
// the parcel stands on the band the order has reached.
//
// The ground is one flat sheet laid back in perspective, four bands long and a
// little more, up to the foot of the wall. What stands on it is placed by the
// same perspective: `--p` is how far up the pitch it is, counted in bands, and
// `--near` how large it looks there.
//
// Layers as in `goal.css.ts`: ground -1, title 0, goal 1 and 2, parcel 3, the
// ball's shadow 5, the ball 6.
//
// When the order is found the parcel runs up the pitch to its place, in small
// hops, with the ball rolling beside it and the steps coming up as it passes
// (`RUN`; the browser moves what has a `view-transition-name`).

import { FINE, flat, GRAIN, shade, TILE } from "./pitch";

const ROOT = "[data-store-root]";
const TRACK = "[data-dressed=track]";
const IN = `${ROOT} ${TRACK}>div`;
const STAGE = `${IN}>[data-order-stage]`;
const PARCEL = `${STAGE}>[data-order-parcel]`;
const STEPS = `${IN}>[data-track-steps]`;
const ORDERS = `${IN}>[data-track-orders]`;
/** The order is in the shopper's hands: the parcel lies in the goal. */
const ARRIVED = `${IN}:has(>[data-track-steps]>:last-child[data-reached])`;
/** The stage has room for words beside the goal. */
const WIDE = "(min-width:1024px) and (min-aspect-ratio:3/2)";
/** The title has two or three lines. */
const TALL = `${IN}:has(>[data-order-stage]>h1 .fit+.fit)`;
const PAINTED = `background:${TILE} 30% 60%/${FINE} var(--o-field);background-blend-mode:hard-light;box-shadow:0 0 0 var(--rule) var(--bk-chalk)`;
const CHALK = flat("var(--bk-chalk)");

const BANDS = 4;
/** How much farther the eye is from the end of a band than from its start. */
const DEEP = 0.16;
/** The ground goes on behind the goal line, up to the wall: so much of a band. */
const BEHIND = 0.35;
const TILT = 60;

const lean = Math.tan((TILT * Math.PI) / 180);
const FAR = 1 + BANDS * DEEP;
/** The eye's distance and one band's length on the sheet, as shares of the
 *  height the four bands have on the page. */
const EYE = (FAR * lean) / (BANDS * DEEP);
const BAND = (DEEP * EYE) / Math.sin((TILT * Math.PI) / 180);
/** How high the end of band `p` stands on the page, in the same share. */
const rise = (p: number) => (FAR / BANDS) * (p / (1 + p * DEEP));
const n = (x: number) => String(+x.toFixed(4));
/** A place on the sheet, `p` bands from its near edge, as a share of its length. */
const at = (p: number) => `${n((100 * p) / (BANDS + BEHIND))}%`;

const TONES = [0, 1, 2, 3].map((k) => `var(--${k % 2 ? "stripe" : "lane"}) ${at(k)} ${at(k === 3 ? BANDS + BEHIND : k + 1)}`).join();
/** From the far edge of the stage; the parcel's drawing is never mirrored. */
const across = (x: string) => `50% + var(--way)*(50% - (${x}))`;

/** The point the pitch runs to, from the far edge. */
const RUNS_TO = 40;
/** The sheet is wider than the stage by this share on each side. */
const OVER = 45;
const SHEET = 1 + (2 * OVER) / 100;
/** The goal area: how far its line reaches from the sheet's far edge. */
const BOX = `(${n((OVER + RUNS_TO - RUNS_TO * FAR) / SHEET)}% + var(--off)*${n(FAR / SHEET)}% + (var(--span) + var(--gap,1rem))*${n(FAR)})`;
const FAR_EDGE = "50% + var(--way)*50%";
const long = 100 / (BANDS + BEHIND);
const AREA = `${CHALK} calc(${FAR_EDGE}) ${at(BEHIND + 1)}/calc${BOX} 1.5rem no-repeat,${CHALK} calc(${FAR_EDGE} - var(--way)*(${BOX} - .75rem)) ${n((BEHIND * long) / (1 - long / 100))}%/.75rem ${n(long)}% no-repeat`;

const RUNS = ".9s cubic-bezier(.3,.7,.35,1)";
/** What stands on the pitch moves in one run; `HERE` keeps it to this page. */
const HERE = ":root:has(.t1k-way)";
const RUNNERS = ["o-way", "o-goal", "o-parcel-shade", "o-parcel", "o-ball-shade", "o-ball"];
const shown = (part: "old" | "new", names: string[]) =>
  names.map((name) => `${HERE}::view-transition-${part}(${name})`).join();
/** Drawn afresh, never faded: two nets, or two sets of lines, would show through each other. */
const DRAWN = ["o-way", "o-goal", "o-ball"];
const FOUND = `${ROOT}:not([data-bk-motion=reduce]) ${TRACK}>div:has(>[data-track-steps])`;
const LEAPS = "animation-timing-function:cubic-bezier(.2,.7,.5,1)";
const LANDS = "animation-timing-function:cubic-bezier(.6,0,.9,.5)";

const RUN = `
@media (prefers-reduced-motion:no-preference){
${PARCEL} .bk-parcel-shadow{view-transition-name:o-parcel-shade}
${STAGE}>.t1k-ball{view-transition-name:o-ball}
${STAGE}>.t1k-ball-shadow{view-transition-name:o-ball-shade}
${STAGE}>.t1k-goal{view-transition-name:o-goal}
${STAGE}>.t1k-way{view-transition-name:o-way}
${RUNNERS.map((name) => `${HERE}::view-transition-group(${name})`).join()}{animation-duration:.9s;animation-timing-function:cubic-bezier(.3,.7,.35,1)}
${shown("old", RUNNERS)},${shown("new", RUNNERS)}{height:100%}
${shown("old", DRAWN)}{display:none}
${shown("new", DRAWN)}{animation:none}
${HERE}::view-transition-group(o-parcel){z-index:1}
${HERE}::view-transition-group(o-ball-shade),${HERE}::view-transition-group(o-ball){z-index:2}
${HERE}::view-transition-group(o-head),${HERE}::view-transition-group(o-bar){z-index:3}
${HERE}::view-transition-image-pair(o-parcel){transform-origin:45% 90%;animation:t1k-hops .9s}
${FOUND}>[data-order-stage]>.t1k-ball>i{--turns:12;animation:t1k-turns-up ${RUNS} backwards}
${FOUND}>[data-track-steps]>li{animation:t1k-comes .3s calc(var(--k)*.13s) backwards}
${FOUND}:has(>[data-track-steps]>:last-child[data-reached])>[data-order-stage]>.t1k-goal>.t1k-net{animation:t1k-gives .7s .62s ease-out}
}
@keyframes t1k-hops{0%{translate:0 0;rotate:0deg;${LEAPS}}14%{translate:0 -13%;rotate:-4deg;${LANDS}}29%{translate:0 0;rotate:0deg;${LEAPS}}43%{translate:0 -9%;rotate:3deg;${LANDS}}57%{translate:0 0;rotate:0deg;${LEAPS}}69%{translate:0 -5%;rotate:-2deg;${LANDS}}81%{translate:0 0;rotate:0deg}100%{translate:0 0;rotate:0deg}}
@keyframes t1k-gives{0%,60%,100%{scale:1;clip-path:inset(0)}25%{scale:1.06;clip-path:inset(2.83%)}45%{scale:1.01;clip-path:inset(.5%)}}
`;

export const TRACKER = `
${ROOT}[data-bk-scheme=dark] ${TRACK}>div{background:radial-gradient(75% 125% at 38% 0,color-mix(in srgb,var(--bk-ink) 32%,transparent),transparent) 0 0/100% 100svh no-repeat}
${ROOT} ${TRACK}{--way:1;--floor:0px;--off:4;--bleed:0px}
${ROOT} ${TRACK}:is(:lang(ar),:lang(ckb),:lang(ku)){--way:-1}
${ROOT} ${TRACK}:has(form){--free:clamp(15rem,100svh - var(--t1-promo,0px) - var(--o-top) - var(--bar) - 12.5rem - var(--more,0px),60rem)}
${ROOT} ${TRACK}:has([data-track-steps]){--free:clamp(21rem,100svh - var(--t1-promo,0px) - var(--o-top) - var(--bar) - 10rem,44rem)}
${IN}{--room:100vw;--p:.3;--sky:clamp(3.5rem,14svh,9rem);--goal:clamp(3.75rem,13.5svh,10rem);--pitch:calc(var(--free) - var(--sky) - var(--goal))}
${TALL}{--sky:clamp(4.5rem,17svh,11rem)}
${[1, 2, 3, 4].map((k) => `${IN}:has(>[data-track-steps]>:nth-child(${k})[data-reached]){--p:${n(k - 0.7)}}`).join("")}
${ARRIVED}{--p:4;--goal:calc(var(--free)*.5)}
${STAGE}{grid-area:1/1/2/-1;--tube:.55rem;--cell:1.55rem;--far:.8;--span:min(56vw,calc(var(--goal)*2.05));--near:calc(1/(1 + var(--p)*${DEEP}));--up:calc(var(--floor) + var(--pitch)*${n(FAR / BANDS)}*var(--p)*var(--near));--wide:calc(min(48vw,(var(--pitch) + var(--goal))*.8)*var(--near));--ball:calc(var(--wide)*.36);--at:60%;--beside:calc(-.46 + .04*var(--way))}
${IN}:has(>[data-track-steps])>[data-order-stage]{--wide:calc(min(46vw,var(--pitch)*.75)*var(--near));--at:${RUNS_TO}% - (${RUNS_TO}% - var(--off)*1% - var(--span)/2)*${n(FAR)}*var(--near);--beside:calc(.46 + .04*var(--way))}
${ARRIVED}>[data-order-stage]{--tube:.8rem;--cell:2.25rem;--span:min(calc(var(--room)*.92),calc(var(--goal)*3));--gap:4rem;--up:calc(var(--floor) + var(--pitch) - .5rem);--wide:calc(var(--goal)*.8);--at:calc(var(--off)*1% + var(--span)*.38)}
${STAGE}>.t1k-way{position:absolute;z-index:-1;inset:auto 0 var(--floor);height:calc(var(--pitch)*${n(rise(BANDS + BEHIND))});overflow:hidden;-webkit-mask:linear-gradient(to top,transparent,#000 2.5rem);mask:linear-gradient(to top,transparent,#000 2.5rem)}
${STAGE}>.t1k-way::before{content:"";position:absolute;inset:auto -${OVER}% 0;height:calc(var(--pitch)*${n(BAND * (BANDS + BEHIND))});transform-origin:calc(${across(`${n(((OVER + RUNS_TO) / (100 + 2 * OVER)) * 100)}%`)}) 100%;transform:perspective(calc(var(--pitch)*${n(EYE)})) rotateX(${TILT}deg);background:linear-gradient(${shade(34)},transparent 9%),${TILE} 30% 60%/${GRAIN},${AREA},${CHALK} 0 ${at(BEHIND)}/100% 1.75rem no-repeat,linear-gradient(to top,${TONES});background-blend-mode:normal,hard-light,normal,normal,normal,normal}
${STAGE}>.t1k-goal{top:calc(var(--over) + var(--sky) + var(--tube)/2);bottom:calc(var(--floor) + var(--pitch) - .25rem);inset-inline:auto calc(var(--off)*1% + var(--tube)/2);width:calc(var(--span) - var(--tube))}
${STAGE}>.t1k-goal::before{bottom:1.1rem}
${STAGE}>h1{position:absolute;z-index:0;inset:var(--over) 0 auto;height:var(--sky);padding:.375rem 1rem 0}
${STAGE}>h1 .fit.fit{--fit-max:calc((var(--sky) - 1.375rem)/var(--stack)/var(--line))}
${PARCEL}{position:absolute;z-index:3;flex:none;margin:0;bottom:var(--up);left:calc(${across("var(--at)")} - var(--wide)*.4);width:var(--wide);height:calc(var(--wide)*.7044)}
${STAGE}>.t1k-ball{top:auto;bottom:calc(var(--up) - var(--ball)*.16);left:calc(${across("var(--at) + var(--wide)*var(--beside)")} - var(--ball)/2);cursor:auto;touch-action:auto;pointer-events:none}
${STAGE}>.t1k-ball-shadow{top:auto;bottom:calc(var(--up) - var(--ball)*.25);left:calc(${across("var(--at) + var(--wide)*var(--beside)")} + var(--ball)*.18);translate:-50% 0}
${STEPS}{grid-area:1/1/2/-1;position:relative;z-index:1;display:flex;flex-direction:column-reverse;gap:0;height:calc(var(--free) + var(--over));margin:0;padding:0 0 var(--floor);pointer-events:none}
${STEPS}>li{flex:none;justify-content:flex-start;gap:.5rem;min-height:0;padding-inline:var(--pad);background:none;color:var(--bk-ink);font-size:1.0625rem;font-weight:500;line-height:1.2}
${[1, 2, 3, 4].map((k) => `${STEPS}>:nth-child(${k}){--k:${k};height:calc(var(--pitch)*${n(rise(k) - rise(k - 1))})}`).join("")}
${STEPS}>:last-child{--k:5;height:var(--goal)}
${STEPS}>[data-reached]{background:none;font-weight:700}
${STEPS}>[aria-current]{min-height:0;background:none;color:var(--bk-ink);font-family:var(--bk-font-display);font-size:min(var(--most,1.875rem),calc(var(--pitch)*.14));font-weight:900}
${ROOT} ${TRACK}:lang(en)>div>[data-track-steps]>:nth-child(4){--most:min(6vw,2.25rem)}
${STEPS}>[aria-current] .material-symbols-outlined{display:none}
${STEPS}>[aria-current]:last-child>span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
${ARRIVED}>[data-order-stage]>h1 .fit.fit{--fit-max:calc((var(--sky) - 2rem)/var(--stack)/var(--line))}
${ARRIVED}>[data-track-steps]{opacity:0}
${ARRIVED} .bk-parcel-shadow{opacity:0}
${ARRIVED}>[data-order-stage]>[data-order-parcel]>.bk-parcel{filter:drop-shadow(1rem .9rem .1rem ${shade(34)})}
@media (max-width:1023px){${ROOT} ${TRACK} form>p{margin-bottom:.625rem;font-size:min(1.0625rem,calc((100vw - 2rem)*.0474))}}
@media (min-width:640px) and (max-width:1023px){${STEPS}>li{font-size:1.25rem}${STEPS}>:nth-child(n){--most:2.25rem}}
${ROOT} ${TRACK} [data-track-add]:nth-child(n){padding-inline:var(--pad)}
${ORDERS}{gap:var(--rule);padding-block:var(--rule);background:none}
${ORDERS}>button{${PAINTED}}
${ORDERS}>[aria-pressed=true]{background:var(--bk-cloth);color:var(--bk-words-on-cloth)}
${IN}>[data-track-says]>div .bg-bk-primary{--bar:4rem;padding-inline:var(--pad);${PAINTED}}
${IN}>[data-track-says]>div{margin:1rem calc(var(--pad)*-1) 0}
@media (min-width:1024px){
${ROOT} ${TRACK}{--floor:var(--t1-promo,0px);--off:6}
${ROOT} ${TRACK}:is(:has([data-track-steps]),:has(form)){--free:calc(100svh - var(--o-top) - var(--t1-promo,0px))}
${IN}{--room:calc(100vw - var(--o-panel-w));--sky:calc(var(--free)*.19);--goal:calc(var(--free)*.27)}
${STAGE}{grid-area:1/3/-1/4;--tube:.9rem;--cell:2.25rem;--span:calc(var(--goal)*2.05)}
${IN}:has(>[data-track-steps])>[data-order-stage]{--wide:calc(var(--pitch)*.85*var(--near))}
${STAGE}>.t1k-way{-webkit-mask:linear-gradient(to top,transparent,#000 2.5rem),linear-gradient(calc(90deg*var(--way)),transparent,#000 5rem);-webkit-mask-composite:source-in;mask:linear-gradient(to top,transparent,#000 2.5rem),linear-gradient(calc(90deg*var(--way)),transparent,#000 5rem);mask-composite:intersect}
${ROOT} ${TRACK} form>label+:is(label,[data-track-add]){--below:var(--t1-promo,0px)}
${ROOT} ${TRACK} form>:is(label.block,[data-track-add]){margin-inline-end:var(--rule)!important}
${ORDERS}{margin-inline-end:var(--rule)}
${IN}>[data-track-says]>div{margin-inline-end:calc(var(--rule) - var(--pad))}
${STEPS}{grid-area:1/3/-1/4;align-self:start;position:sticky;top:calc(var(--o-top) - var(--over));height:calc(100svh - var(--o-top) + var(--over))}
${STEPS}>li{font-size:1.375rem}
${STEPS}>[aria-current]{font-size:clamp(2.25rem,3vw,3.75rem)}
}
@media (min-width:1024px) and (max-aspect-ratio:3/2){${TALL}{--sky:min(24svh,15rem)}}
@media ${WIDE}{
${ARRIVED}{--goal:min(calc(var(--free)*.4),calc(var(--room)*.3))}
${ARRIVED}>[data-order-stage]{--tube:.9rem;--span:calc(var(--goal)*2.05);--gap:1rem;--wide:calc(var(--goal)*.85);--at:calc(var(--off)*1% + var(--span)*.4)}
${ARRIVED}>[data-track-steps]{opacity:1}
${TALL}>[data-order-stage]>h1{inset-inline:0 calc(var(--off)*1% + var(--span) + 2rem);width:auto;height:calc(var(--sky) + var(--goal)*.56)}
${TALL}>[data-order-stage]>h1 .fit.fit.fit{--fit-max:calc((var(--sky) + var(--goal)*.56)/var(--stack)/var(--line))}
${TALL}>[data-track-steps]>:last-child{align-items:flex-end;padding-bottom:.875rem}
}
${RUN}`;
