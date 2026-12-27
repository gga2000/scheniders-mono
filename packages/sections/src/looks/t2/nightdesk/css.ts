// Night desk's page-wide skin: a dark room and one line of light. `.nd-beam`
// is that line, the only glow on the page. The light is the main colour made
// readable on the dark, so a black or navy brand still has one.

import { behindHeader, OPEN_ORDER_FORM, PRODUCT_PAGE_CSS } from "../page-skin";
import { LAST, moreTileCss, wallCss, type Rhythm } from "../wall";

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
& .nd-name{padding-bottom:.28em;font-family:var(--bk-font-display);font-weight:700;line-height:1.25}
& .nd-add{display:inline-flex;width:auto;padding-inline:1.3em;border:0;background:var(--bk-primary);color:var(--bk-on-primary);outline:1.5px solid var(--bk-primary-text);outline-offset:-1.5px}
& .nd-add>span{display:inline}`;
/** The photo stands at the tile's end and melts into the dark, where the words are. */
const BESIDE = `${LARGE}
&{background:var(--bk-surface)}
& .nd-photo{inset-inline-start:auto;-webkit-mask-image:linear-gradient(to var(--to),transparent 8%,#000 56%);mask-image:linear-gradient(to var(--to),transparent 8%,#000 56%)}
& .nd-dark{display:none}
& [data-name-letter]{bottom:0;inset-inline-start:26%}
& .nd-words{inset-inline-end:auto;top:0;flex-direction:column;align-items:flex-start;justify-content:flex-end;gap:20px}
& .nd-name{-webkit-line-clamp:4;text-wrap:balance}`;

const WALL = wallCss(".nd-wall", NIGHT_WALL, {
  phone: {
    lying: `&{aspect-ratio:10/9}${LARGE}
& .nd-words{padding:18px}
& .nd-name{font-size:30px;font-size:clamp(26px,7.8cqi,58px)}
& .nd-price{font-size:24px;font-size:clamp(24px,6.4cqi,40px)}
& .nd-add,& .nd-step{height:48px}`,
  },
  computer: {
    lying: `&{aspect-ratio:8/5}${BESIDE}
& .nd-photo{width:64%}
& .nd-words{width:46%;padding:28px;padding-inline-end:0}
& .nd-name{font-size:38px;font-size:clamp(26px,5.8cqi,46px)}
& .nd-price{font-size:28px;font-size:clamp(24px,4.4cqi,34px)}
& .nd-add,& .nd-step{height:52px;font-size:17px}`,
    big: `&{aspect-ratio:auto;min-height:440px}${LARGE}
& .nd-words{padding:32px}
& .nd-name{font-size:52px;font-size:clamp(34px,7.6cqi,60px)}
& .nd-price{font-size:34px;font-size:clamp(26px,5cqi,40px)}
& .nd-add,& .nd-step{height:56px;font-size:18px}`,
    band: `&{aspect-ratio:auto;height:clamp(420px,40vw,620px)}${BESIDE}
& .nd-photo{width:58%}
& .nd-words{width:48%;gap:24px;padding:clamp(28px,3.6cqi,56px);padding-inline-end:0}
& .nd-name{font-size:72px;font-size:clamp(44px,6cqi,92px)}
& .nd-price{font-size:42px;font-size:clamp(32px,3.4cqi,50px)}
& .nd-add,& .nd-step{height:60px;font-size:19px}`,
  },
});

/** The drawings; every section that uses one carries them (see paint.tsx). */
export const NIGHT_PARTS = `${behindHeader(".nd-open")}
.nd-beam{background:var(--bk-primary-text);box-shadow:0 0 28px 3px color-mix(in srgb,var(--bk-primary-text) 62%,transparent)}
.nd-shade{background:linear-gradient(to top,var(--bk-surface) 0%,color-mix(in srgb,var(--bk-surface) 55%,transparent) 26%,transparent 52%)}
/* Over a photo that was not taken in the dark: words stay readable on white too. */
.nd-shade-own{background:linear-gradient(to top,var(--bk-surface) 0%,color-mix(in srgb,var(--bk-surface) 94%,transparent) 20%,color-mix(in srgb,var(--bk-surface) 84%,transparent) 33%,color-mix(in srgb,var(--bk-surface) 58%,transparent) 44%,color-mix(in srgb,var(--bk-surface) 30%,transparent) 54%,color-mix(in srgb,var(--bk-surface) 11%,transparent) 64%,transparent 76%)}
/* A product without a photo: its letter stands clear of the words. */
.nd-photo [data-name-letter]{bottom:30%}
.nd-shade-top{background:linear-gradient(to bottom,color-mix(in srgb,var(--bk-surface) 88%,transparent) 0%,color-mix(in srgb,var(--bk-surface) 62%,transparent) 42%,transparent 72%)}
@keyframes nd-on{0%{opacity:0}8%{opacity:.55}13%{opacity:.08}24%{opacity:.8}30%{opacity:.35}52%{opacity:1}100%{opacity:1}}
@keyframes nd-up{from{opacity:0;transform:translateY(26px)}to{opacity:1;transform:none}}
@keyframes nd-grow{from{transform:scaleY(0)}to{transform:none}}
@media (prefers-reduced-motion:no-preference){
.nd-on{animation:nd-on 1.5s linear both}
.nd-up{animation:nd-up .8s cubic-bezier(.2,.8,.2,1) .7s both}
@supports (animation-timeline:view()){
.nd-grow{transform-origin:top;animation:nd-grow linear both;animation-timeline:view();animation-range:entry 10% cover 40%}
.nd-wall>:nth-child(n+3) .nd-photo{animation:nd-lit linear both;animation-timeline:view();animation-range:entry 0% entry 95%}
@keyframes nd-lit{from{filter:brightness(.25) saturate(.6)}to{filter:none}}
}}
${WALL}${moreTileCss(".nd-wall", { ground: "color-mix(in srgb,var(--bk-ink) 8%,var(--bk-surface))", ink: "var(--bk-ink)", number: "var(--bk-primary-text)", pill: "var(--bk-primary)", pillInk: "var(--bk-on-primary)", corner: "0", pillCorner: "0" })}`;

/** The rest of the page, only in a store that wears this look. */
export const NIGHT_CSS = `
[data-store-root]{--bk-letter:color-mix(in srgb,var(--bk-primary) 70%,transparent);--bk-letter-weight:700;--t2-letter-ground:none;--t2-corner:0px;--t2-button:0px;--t2-pick:0px;--t2-card:0px;--t2-tile:transparent;--t2-edge:color-mix(in srgb,var(--bk-ink) 32%,transparent);--t2-picked:var(--bk-ink);--t2-on-picked:var(--bk-surface);--t2-stage:0px;--t2-thumb:0px;--t2-bar:80px;--t2-gap:0px}
[data-store-root]{background:var(--bk-surface);color-scheme:dark}
/* A main colour as dark as the room (black, navy): its buttons keep an edge of light. */
[data-store-root] :is(a,button).bg-bk-primary{outline:1.5px solid var(--bk-primary-text);outline-offset:-1.5px}
[data-section-type="pdp_gallery"] section{padding:0}
[data-section-type="pdp_gallery"] section>div{max-width:none;border-radius:0}
[data-gallery-thumbs]{padding-inline:16px}
[data-pdp-info-plain] h1{font-size:clamp(34px,10vw,58px);line-height:1.2;font-weight:700}
[data-pdp-info-plain] h1+div{margin-top:.75rem}
[data-pdp-info-plain] h1+div>bdi{font-size:clamp(28px,7vw,40px);font-weight:600;color:var(--bk-primary-text)}
[data-buy-button] button{box-shadow:0 0 44px color-mix(in srgb,var(--bk-primary) 35%,transparent)}
${PRODUCT_PAGE_CSS}
${OPEN_ORDER_FORM}
`;
