// Night desk's page-wide skin: a dark room and one line of light. `.nd-beam`
// is that line, the only glow on the page. The light is the main colour made
// readable on the dark, so a black or navy brand still has one.

import { FILLS_BOX } from "../kit";
import { behindHeader, OPEN_ORDER_FORM, PRODUCT_PAGE_CSS } from "../page-skin";
import { LAST, moreTileCss, wallCss, type Rhythm } from "../wall";
import { STRIP } from "./light";

/** One large photo, four small ones, then two lying ones. */
export const NIGHT_WALL: Rhythm = {
  group: 7,
  phone: [
    { shape: "lying", at: 1 },
    { shape: "lying", at: 2, left: LAST },
    { shape: "lying", at: 4, left: LAST },
    { shape: "lying", at: 6, left: LAST },
  ],
  computer: [
    { shape: "big", at: 1, left: [4], turns: true },
    { shape: "lying", at: 1, left: [2, 3] },
    { shape: "lying", at: 2, left: LAST },
    { shape: "lying", at: 4, left: LAST },
    { shape: "lying", at: 6, left: [2] },
    { shape: "lying", at: 7 },
    { shape: "band", at: 1, left: LAST },
    { shape: "band", at: 6, left: LAST },
  ],
};

/** Sizes are parts of the tile's own width (`cqi`); the first one of a pair is
 *  for a browser that does not know them. */
const LARGE = `
& .nd-name{margin-top:-.1em;padding:.1em 0 .28em;font-family:var(--bk-font-display);font-weight:700;line-height:1.25;text-wrap:balance}
& .nd-name[data-long]{--long:.8;padding-bottom:.085em;line-height:max(1.46,var(--t2-lines,0))}
& .nd-add{display:inline-flex;width:auto;padding-inline:1.3em;border:0;background:var(--bk-primary);color:var(--bk-on-primary);outline:1.5px solid var(--bk-button-edge);outline-offset:-1.5px}
& .nd-add>span{display:inline}
& .nd-edge{display:block}`;
/** The photo stands at the tile's end, the words on the dark beside it: ours
 *  melts into that dark, a shop's own ends on a line of light. */
const BESIDE = `${LARGE}
&{background:var(--bk-surface)}
& .nd-photo{inset-inline-start:auto;-webkit-mask-image:linear-gradient(to var(--to),transparent 8%,#000 56%);mask-image:linear-gradient(to var(--to),transparent 8%,#000 56%)}
& .nd-dark{display:none}
& .nd-words{inset-inline-end:auto;top:0;flex-direction:column;align-items:flex-start;justify-content:flex-end;gap:20px}
& .nd-name{-webkit-line-clamp:4}
&[data-own]{flex-direction:row-reverse}
&[data-own] .nd-photo{aspect-ratio:auto;-webkit-mask-image:none;mask-image:none}
&[data-own] .nd-words{flex:1;width:auto;min-width:0}
&[data-own] .nd-words>div{align-self:auto}
& .nd-edge{inset-block:0;inset-inline-start:auto;width:3px;height:auto}`;

const WALL = wallCss(".nd-wall", NIGHT_WALL, {
  phone: {
    // Our photo ends over the words and melts into the dark they stand on, so a
    // name never lies across a lit product.
    lying: `&:not([data-own]){aspect-ratio:13/14}${LARGE}
&:not([data-own]) .nd-photo{bottom:17%;-webkit-mask-image:linear-gradient(to top,transparent,#000 30%);mask-image:linear-gradient(to top,transparent,#000 30%)}
& .nd-words{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;column-gap:12px;padding:18px}
& .nd-words>div{display:contents}
& .nd-words>div>*{grid-column:1}
& .nd-words>div>.nd-name{grid-column:1/-1}
& .nd-words>span:not(.nd-edge){grid-column:2;grid-row:2/span 2}
& .nd-name{font-size:30px;font-size:calc(clamp(26px,7.8cqi,58px)*var(--long,1))}
& .nd-price{font-size:24px;font-size:clamp(24px,6.4cqi,40px)}
& .nd-add,& .nd-step{height:48px}`,
  },
  computer: {
    lying: `&{aspect-ratio:8/5}${BESIDE}
& .nd-photo{width:64%}
&[data-own] .nd-photo{width:58%}
& .nd-words{width:46%;padding:28px;padding-inline-end:0}
&[data-own] .nd-words{padding-inline-end:24px}
& .nd-name{font-size:38px;font-size:calc(clamp(26px,5.8cqi,46px)*var(--long,1))}
& .nd-price{font-size:28px;font-size:clamp(24px,4.4cqi,34px)}
& .nd-add,& .nd-step{height:52px;font-size:17px}`,
    big: `&{aspect-ratio:auto;min-height:440px}${LARGE}
&[data-own] .nd-photo{flex:1;aspect-ratio:auto;min-height:0}
&[data-own] .nd-words{flex:none}
& .nd-words{padding:32px}
& .nd-name{font-size:52px;font-size:calc(clamp(34px,7.6cqi,60px)*var(--long,1))}
& .nd-price{font-size:34px;font-size:clamp(26px,5cqi,40px)}
& .nd-add,& .nd-step{height:56px;font-size:18px}`,
    band: `&{aspect-ratio:auto;height:clamp(420px,40vw,620px)}${BESIDE}
& .nd-photo{width:58%}
&[data-own] .nd-photo{width:52%}
& .nd-words{width:48%;gap:24px;padding:clamp(28px,3.6cqi,56px);padding-inline-end:0}
&[data-own] .nd-words{padding-inline-end:32px}
& .nd-name{font-size:72px;font-size:calc(clamp(44px,6cqi,92px)*var(--long,1))}
& .nd-price{font-size:42px;font-size:clamp(32px,3.4cqi,50px)}
& .nd-add,& .nd-step{height:60px;font-size:19px}`,
  },
});

/** A window wider than it is tall takes the wide photo of the desk. */
export const WIDE_DESK = "(min-width:760px) and (orientation:landscape)";
const TRACK = `box-sizing:border-box;height:12px;border:0;border-radius:99px;background:radial-gradient(circle at 50% 50%,rgb(255 255 255/.85) 0 1px,transparent 3.5px) 50% 50%/13px 100%,var(--strip)`;
const THUMB = "box-sizing:border-box;width:34px;height:34px;border:5px solid #fff;border-radius:50%;background:var(--light,var(--bk-primary));box-shadow:0 0 22px var(--light,var(--bk-primary)),0 2px 8px rgb(0 0 0/.6)";
/** The opening's own desk. The photo stands so that the desk's front edge lies
 *  just over the strip of light, whatever the window: below the edge the photo is
 *  black, and its box may go on under the words. --h is the opening's height,
 *  --foot what the strip and the buttons take of it, --desk what stands on the
 *  desk; the line fills the wall over it and never comes down on the screen. A
 *  second line (--sub) stands beside the desk where a wide window has the room,
 *  or takes its height from the first (--under). */
export const DESK = `
.nd-desk,[data-store-root]:has(.nd-desk) [data-bare]{--bk-ink:var(--night-ink)}
.nd-desk{--h:max(520px,min(100svh - var(--t2-over,0px),1000px));--foot:164px;--desk:36.5vw;--top:clamp(74px,10svh,92px);--tw:calc(100vw - 40px);--th:calc(var(--h) - var(--foot) - var(--desk) - var(--top) - var(--sub,0px) - 14px);isolation:isolate;display:flex;flex-direction:column;box-sizing:border-box;min-height:var(--h);padding:var(--top) 20px 24px;background:var(--night)}
.nd-line,.nd-ways,.nd-strip{position:relative;z-index:1}
.nd-line{pointer-events:none;padding-bottom:calc(var(--desk) + 38px)}
[data-preview] .nd-line>*{pointer-events:auto}
.nd-title{--hang:.2;font-size:clamp(34px,${FILLS_BOX},38vw);line-height:var(--lead)}
.nd-room{--tower:radial-gradient(38% 15% at 85% 78%,#000 25%,transparent);--screen:radial-gradient(48% 15% at 46% 74%,#000 35%,transparent);position:absolute;inset-inline-end:0;bottom:calc(var(--foot) - 20.4vw);width:100%;aspect-ratio:9/16;mix-blend-mode:lighten;-webkit-tap-highlight-color:transparent}
.nd-room img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.nd-room::after{content:"";position:absolute;inset:-1px;background:linear-gradient(to bottom,#000 0%,transparent 14%),linear-gradient(to top,#000 5%,transparent 11%)}
.nd-lamp{position:absolute;inset:0;isolation:isolate;background:#000;color:var(--light,var(--bk-primary));opacity:0;-webkit-mask-image:var(--lamp,none);mask-image:var(--lamp,none)}
.nd-colour{position:absolute;inset:0;background:currentColor;mix-blend-mode:multiply}
.nd-colour~picture img{mix-blend-mode:screen}
[data-on]>.nd-room>.nd-lamp{opacity:1}
.nd-strip{--strip:${STRIP};display:flex;align-items:center;gap:14px;margin-top:auto;font-family:var(--bk-font-body);font-size:16px;font-weight:600;color:var(--bk-ink)}
.nd-strip input{flex:1;min-width:0;height:52px;margin:0;-webkit-appearance:none;appearance:none;background:linear-gradient(to bottom,var(--night) 4%,color-mix(in srgb,var(--night) 64%,transparent) 50%,var(--night) 96%),var(--strip) 0 2px/100% calc(100% - 4px) no-repeat;border-radius:26px;outline:0;opacity:.3;direction:ltr;touch-action:pan-y;cursor:grab}
[data-on]>.nd-strip input{opacity:1}
.nd-strip input::-webkit-slider-runnable-track{${TRACK}}
.nd-strip input::-moz-range-track{${TRACK}}
.nd-strip input::-webkit-slider-thumb{-webkit-appearance:none;margin-top:-11px;${THUMB}}
.nd-strip input::-moz-range-thumb{${THUMB}}
.nd-strip input:focus-visible::-webkit-slider-thumb{outline:3px solid var(--bk-ink);outline-offset:3px}
.nd-strip input:focus-visible::-moz-range-thumb{outline:3px solid var(--bk-ink);outline-offset:3px}
.nd-ways{order:1;margin-top:8px}
.nd-desk:not([data-plain]) .nd-room{cursor:pointer}
.nd-desk[data-plain]{--foot:108px}
.nd-desk[data-plain] .nd-ways{margin-top:auto}
.nd-line p{margin-top:40px}
@media (scripting:none){.nd-lamp,.nd-strip input{opacity:1}}
@media ${WIDE_DESK}{
.nd-desk{--h:max(540px,min(100svh - var(--t2-over,0px),1000px));--w:min(100vw,1.6*var(--h));--foot:128px;--desk:calc(.2278*var(--w));--top:clamp(80px,13svh,124px);--in:max(40px,(100vw - 96rem)/2 + 40px);--tw:calc(100vw - 2*var(--in));--under:clamp(0px,(400px - (100vw - .82*var(--w) - var(--in)))*999,var(--sub,0px));--th:calc(var(--h) - var(--foot) - var(--desk) - var(--top) - var(--under) - 14px);display:grid;grid-template:1fr auto/auto minmax(0,1fr);column-gap:32px;align-items:center;padding:var(--top) var(--in) 40px}
.nd-line{grid-column:1/-1;align-self:start;padding-bottom:calc(var(--desk) + 46px - var(--sub,0px) + var(--under))}
.nd-title{font-size:clamp(40px,${FILLS_BOX},250px)}
.nd-room{--tower:radial-gradient(14% 30% at 75% 65%,#000 25%,transparent);--screen:radial-gradient(26% 26% at 50% 57%,#000 35%,transparent);width:var(--w);aspect-ratio:16/9;bottom:calc(var(--foot) - .0816*var(--w))}
.nd-room::after{background:linear-gradient(to bottom,#000 0%,transparent 22%),linear-gradient(to top,#000 5%,transparent 12%),linear-gradient(to var(--far),#000 0%,transparent 12%)}
.nd-ways{order:0;margin:0}
.nd-strip{--side:max(0px,.5*var(--w) - 210px - var(--in));justify-self:end;width:min(420px,100% - var(--side));margin:0;margin-inline-end:var(--side)}
}
@media (prefers-reduced-motion:no-preference){
[data-on]>.nd-room>.nd-lamp{animation:nd-lights 1.7s step-end}
.nd-strip input{transition:opacity .5s 1.5s}
}
@keyframes nd-lights{0%{opacity:0;--lamp:var(--tower)}5%{opacity:.8}9%{opacity:0}15%{opacity:1}44%{opacity:1;--lamp:var(--tower),var(--screen)}76%{opacity:.35;--lamp:none}80%{opacity:0}84%{opacity:.75}90%{opacity:.4}94%{opacity:1}}
`;

/** What was photographed in the dark stands in the dark in every shop: one that
 *  picked a light page gets the same night there, and light words on it. In the
 *  look's own colours the night is the page. */
const NIGHT = `
[data-store-root]{--night:var(--bk-surface);--night-alt:var(--bk-surface-alt);--night-ink:var(--bk-ink);--night-mark:var(--bk-primary-text);--night-edge:var(--bk-button-edge)}
@supports (color:oklab(from red min(l,.2) a b)){[data-store-root]{--night:oklab(from var(--bk-surface) min(l,.17) a b);--night-alt:oklab(from var(--bk-surface-alt) min(l,.22) a b);--night-ink:oklab(from var(--bk-ink) max(l,.93) a b);--night-mark:oklab(from var(--bk-primary-text) max(l,.66) a b);--night-edge:oklab(from var(--bk-primary) max(l,.66) a b/clamp(0,(.33 - l)*99,1))}}
/* The light around a lit line. A black one, on a light page, gives none. */
[data-store-root]{--glow:color-mix(in srgb,var(--bk-primary-text) 62%,transparent)}
@supports (color:oklab(from red l a b)){[data-store-root]{--glow:oklab(from var(--bk-primary-text) l a b/clamp(0,(l - .3)*3,.62))}}
.nd-night{--bk-surface:var(--night);--bk-surface-alt:var(--night-alt);--bk-ink:var(--night-ink);--bk-ink-soft:color-mix(in srgb,var(--night-ink) 70%,var(--night));--bk-primary-text:var(--night-mark);--bk-button-edge:var(--night-edge)}`;

/** A shop's own photo, taken by day and mostly on white, would light the whole
 *  room up. Here it stands in a pool of light, and falls off to the page around
 *  it as far as the page is dark: on a light one nothing is seen of it. */
const LIT = '[data-photo-frame]:has(>img:not([src*="t2_nightdesk"]))';
const lit = (dark: number) => `oklab(from var(--bk-surface) 0 0 0/calc(1 - ${dark}*clamp(0,(.8 - l)*2,1)))`;
const POOL_OF_LIGHT = `radial-gradient(ellipse 84% 84% at 50% 46%,#000 8%,${lit(0.06)} 28%,${lit(0.19)} 44%,${lit(0.42)} 60%,${lit(0.66)} 78%,${lit(0.84)})`;
const POOL = `
@supports (color:oklab(from red l a b)){${LIT}{-webkit-mask-image:${POOL_OF_LIGHT};mask-image:${POOL_OF_LIGHT}}}`;

/** The drawings; every section that uses one carries them (see paint.tsx). */
export const NIGHT_PARTS = `${behindHeader(".nd-open")}${NIGHT}${POOL}
.nd-cta{background:var(--pick,var(--bk-primary));color:var(--on-pick,var(--bk-on-primary));outline:1.5px solid var(--pick,var(--night-edge));outline-offset:-1.5px}
.nd-beam{background:var(--bk-primary-text);box-shadow:0 0 28px 3px var(--glow)}
.nd-shade{background:linear-gradient(to top,var(--bk-surface) 0%,color-mix(in srgb,var(--bk-surface) 55%,transparent) 26%,transparent 52%)}
.nd-shade-top{background:linear-gradient(to bottom,color-mix(in srgb,var(--bk-surface) 88%,transparent) 0%,color-mix(in srgb,var(--bk-surface) 62%,transparent) 42%,transparent 72%)}
@keyframes nd-on{0%{opacity:0}8%{opacity:.55}13%{opacity:.08}24%{opacity:.8}30%{opacity:.35}52%{opacity:1}}
@keyframes nd-up{from{opacity:0;transform:translateY(26px)}}
@keyframes nd-grow{from{transform:scaleY(0)}}
@media (prefers-reduced-motion:no-preference){
.nd-on{animation:nd-on 1.5s linear both}
.nd-up{animation:nd-up .8s cubic-bezier(.2,.8,.2,1) .7s both}
@supports (animation-timeline:view()){
.nd-grow{transform-origin:top;animation:nd-grow linear both;animation-timeline:view();animation-range:entry 10% cover 40%}
.nd-wall>:nth-child(n+3) .nd-photo{animation:nd-lit linear both;animation-timeline:view();animation-range:entry 0% entry 95%}
@keyframes nd-lit{from{filter:brightness(.25) saturate(.6)}}
}}
${WALL}${moreTileCss(".nd-wall", { ground: "color-mix(in srgb,var(--bk-ink) 8%,var(--bk-surface))", ink: "var(--bk-ink)", number: "var(--bk-primary-text)", pill: "var(--bk-primary)", pillInk: "var(--bk-on-primary)", corner: "0", pillCorner: "0" })}`;

/** The rest of the page, only in a store that wears this look. */
export const NIGHT_CSS = `
[data-store-root]{--t2-own:1.15;--bk-letter:color-mix(in srgb,var(--bk-primary) 70%,transparent);--bk-letter-weight:700;--t2-letter-ground:none;--t2-corner:0px;--t2-button:0px;--t2-pick:0px;--t2-card:0px;--t2-tile:transparent;--t2-edge:color-mix(in srgb,var(--bk-ink) 32%,transparent);--t2-picked:var(--bk-ink);--t2-on-picked:var(--bk-surface);--t2-stage:0px;--t2-thumb:0px;--t2-bar:80px;--t2-gap:0px;--t2-name-gap:40px}
[data-store-root]{background:var(--bk-surface);color-scheme:var(--bk-scheme,dark)}
/* A main colour as dark as the room: its buttons keep an edge of light. */
[data-store-root] :is(a,button).bg-bk-primary:not(:focus-visible){outline:1.5px solid var(--bk-button-edge);outline-offset:-1.5px}
[data-section-type="pdp_gallery"] section{padding:0}
[data-section-type="pdp_gallery"] section>div{max-width:none;border-radius:0}
[data-gallery-thumbs]{padding-inline:16px}
[data-pdp-info-plain] h1{font-size:clamp(34px,10vw,58px);line-height:1.2;font-weight:700}
[data-pdp-info-plain]>div{margin-top:.75rem}
[data-pdp-info-plain]>div>bdi{font-size:clamp(28px,7vw,40px);line-height:max(36px,1.15em);font-weight:600;color:var(--bk-primary-text)}
[data-buy-button] button{box-shadow:0 0 44px color-mix(in srgb,var(--glow) 56%,transparent)}
${PRODUCT_PAGE_CSS}${POOL}
${OPEN_ORDER_FORM}
`;
