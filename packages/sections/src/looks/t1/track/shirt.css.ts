// The player with the shopper's size on his back, the ladder of sizes under
// him, and what is in stock in that one.
//
// His photo is of a plain white shirt. What is printed on it, and the shop's
// colour where white would not be seen, is one flat layer in the shirt's own
// shape, multiplied into the photo, so that every fold goes through the number.
// A second, faint layer gives dark cloth the light of its folds back.
// From the back: title 0, player 1, ladder and pieces 2.

import { NARROW, WIDE } from "../windows";
import { FINE, GRAIN, rim, SHADE, shade, TILE } from "./pitch";
import { DOTS, lead, priceIn } from "../title-face";

const layer = (file: string) => `url(/looks/t1/${file}.webp) 0 0/100% 100% no-repeat`;
const SHIRT_SHAPE = `-webkit-mask:${layer("player-shirt")};mask:${layer("player-shirt")}`;
/** The number passes behind his sides, not off the edge of a box. */
const ROUND = "linear-gradient(to right,transparent,#000 9%,#000 91%,transparent)";
const FALLS = `.5rem .65rem .06rem ${shade(34)}`;

export const SHIRT = `
.t1k-team{${SHADE};--rung:4rem;--line:.3rem;--h:max(23.5rem,calc(100svh - 3.5rem - var(--rung) - min(15.5rem,32svh)));--man:min(142vw,calc((var(--h) - 1rem)*1.05));--ph:7.25rem;position:relative;isolation:isolate;overflow:clip;background:${TILE} 0 0/${GRAIN} var(--bk-surface);background-blend-mode:hard-light;color:var(--bk-ink)}
[data-bk-scheme=dark] .t1k-team::before{content:"";position:absolute;z-index:-1;inset:0 0 auto;height:var(--h);background:radial-gradient(75% 95% at 36% 22%,color-mix(in srgb,var(--bk-ink) 38%,transparent),transparent);-webkit-mask:linear-gradient(transparent,#000 7rem);mask:linear-gradient(transparent,#000 7rem)}
.t1k-ask{font-weight:900;line-height:${lead(0.95)}}
[data-bk-scheme=dark] .t1k-ask{color:var(--bk-primary-display)}
.t1k-fig{font-family:var(--bk-font-figures);font-weight:900}
.t1k-scene{position:relative;z-index:1;height:var(--h);overflow:clip;pointer-events:none}
.t1k-man{position:absolute;top:.75rem;left:50%;width:var(--man);aspect-ratio:1120/1688;translate:-50% 0;isolation:isolate}
.t1k-man>*{position:absolute;inset:0;width:100%;height:100%;max-width:none}
.t1k-man-shade{z-index:-1;inset:calc(var(--man)*-.05);width:auto;height:auto;translate:calc(var(--man)*.046) calc(var(--man)*.044);background:${shade(36)};-webkit-mask:${layer("player-shade")};mask:${layer("player-shade")}}
.t1k-print{${SHIRT_SHAPE};background:var(--bk-cloth);color:var(--bk-on-cloth);mix-blend-mode:multiply}
.t1k-man-light{background:${layer("player-light")};mix-blend-mode:screen;${SHIRT_SHAPE}}
.t1k-club{--fit-max:calc(var(--man)*.078);position:absolute;bottom:67.9%;left:29%;right:28.5%;font-weight:900;line-height:1.05;text-align:center}
.t1k-club[data-lines="2"]{--fit-max:calc(var(--man)*.055)}
.t1k-back{position:absolute;top:32%;left:27%;right:26.5%;height:30%;overflow:clip;pointer-events:auto;touch-action:pan-y;cursor:grab;-webkit-mask:${ROUND};mask:${ROUND};user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}
.t1k-back:active{cursor:grabbing}
.t1k-strip{display:flex;height:100%;translate:calc(var(--at)*var(--side)*100% + var(--pull,0px))}
.t1k-num{--fit-max:calc(var(--man)*.35);flex:none;display:grid;align-content:center;width:100%;padding-inline:5%;line-height:1;text-align:center}
.t1k-num.t1k-fig{letter-spacing:-.01em}
.t1k-num.font-bk-display{font-weight:900}
.t1k-num[data-letters="1"]{--fit-max:calc(var(--man)*.41)}
.t1k-lines{position:relative;z-index:2;isolation:isolate}
.t1k-lines::after{content:"";position:absolute;inset:0;background:${TILE} 30% 60%/${FINE};mix-blend-mode:hard-light;pointer-events:none}
.t1k-ladder{display:flex;height:calc(var(--rung) + var(--line)*2);overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none;border-block:var(--line) solid var(--bk-chalk);background:var(--box)}
.t1k-ladder::-webkit-scrollbar,.t1k-stock>ul::-webkit-scrollbar{display:none}
.t1k-rung{flex:1 0 auto;min-width:var(--rung);padding-inline:.6rem;border-inline-end:var(--line) solid var(--bk-chalk);font-size:1.75rem;line-height:1.1;white-space:nowrap;-webkit-tap-highlight-color:transparent;transition:background-color .15s,color .15s}
.t1k-rung.font-bk-display{padding-inline:1.1rem;font-size:1.375rem;font-weight:900}
.t1k-rung[data-ends]{border-inline-end-width:calc(var(--line)*3.5)}
.t1k-rung:last-child{border-inline-end:0}
.t1k-rung[aria-pressed=true]{background:var(--bk-cloth);color:var(--bk-on-cloth)}
.t1k-rung:focus-visible{outline:3px solid currentColor;outline-offset:-6px}
.t1k-stock{position:relative;z-index:2;padding-block:.8rem 1.75rem}
.t1k-in{padding-inline:1rem;font-weight:700;line-height:1.5}
.t1k-stock>ul{display:flex;gap:1.5rem;overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x proximity;scroll-padding-inline:1rem;scrollbar-width:none;padding:.5rem 1rem 0}
.t1k-mine{flex:none;scroll-snap-align:start;display:grid;grid-template:var(--ph) auto minmax(2.75rem,auto)/auto minmax(0,1fr);gap:.375rem .6rem;width:9.75rem}
.t1k-mine[data-board]{--ph:9.25rem}
.t1k-mine-photo{position:relative;grid-area:1/1/2/-1;-webkit-tap-highlight-color:transparent}
.t1k-mine-photo img{object-fit:contain;object-position:50% 100%;filter:drop-shadow(${FALLS})}
.t1k-mine-board{justify-self:start;height:100%;aspect-ratio:1;max-width:100%;${rim(".35rem")};box-shadow:0 0 0 1px ${shade(12)},${FALLS}}
.t1k-mine-board img{object-fit:cover;object-position:50% 50%;filter:none}
.t1k-mine-name{grid-area:2/1/3/-1;margin-top:.325rem;unicode-bidi:isolate;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:1;overflow:hidden;font-size:1rem;font-weight:600;line-height:1.5;${DOTS}}
.t1k-mine .t1k-mine-price{grid-area:3/1;align-self:center;${priceIn("var(--room,6.5rem)", "var(--price,1.45rem)", 0.44, 1.15)};font-weight:900;line-height:1.3}
.t1k-mine .t1k-mine-price small{margin:0;font:700 .55em/1 var(--bk-font-body),sans-serif}
.t1k-mine-plus{position:relative;grid-area:3/2;align-self:center;width:2.75rem;height:2.75rem}
.t1k-rest{flex:none;scroll-snap-align:start;width:8rem}
.t1k-rest>a{display:grid;place-items:center;height:var(--ph);padding:.75rem;border:var(--line) solid var(--bk-chalk);font-weight:700;text-align:center}
.t1k-next{display:none}
@media (hover:hover){
.t1k-rung:not([aria-pressed=true]):hover,.t1k-rest>a:hover,.t1k-next:hover{background:color-mix(in srgb,var(--bk-chalk) 24%,transparent)}
.t1k-mine-photo img{transition:scale .25s cubic-bezier(.2,.7,.2,1)}
.t1k-mine:hover .t1k-mine-photo:not(.t1k-mine-board) img{scale:1.05}
.t1k-mine-name:hover{text-decoration:underline;text-underline-offset:.25em}
}
@media (prefers-reduced-motion:no-preference){
[data-store-root]:not([data-bk-motion=reduce]) .t1k-strip:not([data-held]){transition:translate .55s cubic-bezier(.25,.9,.3,1)}
.t1k-mine[data-enters]{animation:t1k-in .35s cubic-bezier(.2,.7,.2,1) backwards;animation-delay:calc(sibling-index()*40ms)}
@supports (animation-timeline:view()){
[data-store-root]:not([data-bk-motion=reduce]) .t1k-man{animation:t1k-rise linear backwards;animation-timeline:view();animation-range:entry 10% entry 90%}
}
}
@keyframes t1k-rise{from{transform:translateY(12%)}}
@media ${NARROW}{
.t1k-ask[data-beside]{--fit-max:calc(min(8rem,12svh)/var(--rows));position:absolute;z-index:0;top:clamp(1rem,5.2svh,4rem);inset-inline-start:.75rem;width:calc(50vw - 1.35rem - var(--man)*.116)}
.t1k-ask[data-beside]>.fit>span>span{display:grid;grid-template:repeat(var(--rows),auto)/100% 100%;grid-auto-flow:column;column-gap:calc(var(--man)*.232 + 1.2rem);text-align:center}
.t1k-ask:not([data-beside]){--fit-max:4.5rem;position:relative;padding:1.25rem 1rem .25rem}
.t1k-ask>.t1k-ask-wide{display:none}
.t1k-stock>ul[data-few="1"]>.t1k-mine{width:100%;grid-template:auto auto 1fr/45% minmax(0,1fr) auto;column-gap:1.25rem}
.t1k-stock>ul[data-few="1"] .t1k-mine-photo{grid-area:1/1/4/2;height:9.5rem}
.t1k-stock>ul[data-few="1"] .t1k-mine-name{grid-area:1/2/2/-1;margin-top:.25rem;-webkit-line-clamp:2;font-size:1.25rem;font-weight:700}
.t1k-stock>ul[data-few="1"] .t1k-mine-price{--price:2rem;--room:(55vw - 6.4rem);grid-area:2/2}
.t1k-stock>ul[data-few="1"] .t1k-mine-plus{grid-area:2/3}
.t1k-stock>ul[data-few="2"]>.t1k-mine{--ph:8.5rem;width:calc(50% - .75rem)}
}
@media ${WIDE}{
.t1k-team{--rung:5.5rem;--h:clamp(31rem,calc(100svh - 4.5rem),76rem);--man:min(48vw,calc((var(--h) - var(--rung))*.875));--ph:min(30svh,15vw);--most:min(32svh,20vw);--air:calc(var(--h) - var(--rung) - var(--most) - 11rem);--gap:clamp(1rem,2vw,2.5rem);--n:4;--px:clamp(1.5rem,3.3vw,4rem);display:grid;grid-template:auto minmax(0,1fr) auto/minmax(0,1fr) calc(var(--man)*1.02);height:var(--h)}
[data-bk-scheme=dark] .t1k-team::before{height:auto;inset:0}
.t1k-scene{grid-area:1/2/4/3;height:auto;overflow:visible}
.t1k-man{top:.5rem;left:49%}
.t1k-ask{--fit-max:min(27svh,calc(var(--air)*1.05/var(--wide)));grid-area:1/1;z-index:0;padding:clamp(1rem,2.6svh,2.5rem) var(--px) 0;padding-inline-end:0}
.t1k-ask>.t1k-ask-tall{display:none}
.t1k-ask[data-beside]{--fit-max:min(27svh,var(--air));margin-inline-end:calc(var(--man)*-.26)}
.t1k-ask[data-beside]>.fit::after{white-space:nowrap}
.t1k-ask[data-beside]>.fit .block{display:inline}
.t1k-lines{grid-area:3/1/4/3}
.t1k-rung{font-size:2.4rem}
.t1k-rung.font-bk-display{font-size:1.75rem}
.t1k-stock{grid-area:2/1;align-self:end;display:grid;grid-template:auto auto/minmax(0,1fr) auto;align-items:center;gap:.75rem 1rem;min-width:0;padding-block:0 1.5rem;padding-inline-start:var(--px)}
.t1k-in{padding:0;font-size:1.25rem}
.t1k-stock>ul{grid-area:2/1/3/3;gap:var(--gap);scroll-snap-type:x mandatory;margin-inline:-1rem;padding-top:0}
.t1k-mine[data-board]{--ph:inherit}
.t1k-mine{--price:1.75rem;--room:9vw;width:calc((100% - (var(--n) - 1)*var(--gap))/var(--n))}
.t1k-mine-name{font-size:1.0625rem}
.t1k-mine-plus{width:3rem;height:3rem}
.t1k-stock>ul[data-few]{--n:2;--ph:var(--most)}
.t1k-stock:has(li:nth-child(5)) .t1k-next{display:grid;place-items:center;width:3.25rem;height:3.25rem;border:var(--line) solid var(--bk-chalk)}
.t1k-next:focus-visible{outline:3px solid var(--bk-ink);outline-offset:3px}
}
@media ${WIDE.split(",").map((w) => `${w} and (max-width:1279.98px)`).join(",")}{
.t1k-team{--n:3}
.t1k-stock:has(li:nth-child(4)) .t1k-next{display:grid;place-items:center;width:3.25rem;height:3.25rem;border:var(--line) solid var(--bk-chalk)}
}
@media ${WIDE.split(",").map((w) => `${w} and (max-height:680px)`).join(",")}{
.t1k-team{--rung:4.5rem;--ph:min(25svh,15vw);--most:min(27svh,20vw)}
.t1k-stock{padding-bottom:1rem}
}
`;
