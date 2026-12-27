// Livery's page-wide skin: open sky, two racing stripes and the number plate.

import { behindHeader, CUT_OUT, OPEN_ORDER_FORM, PRODUCT_PAGE_CSS } from "../page-skin";
import { LAST, moreTileCss, wallCss, type Rhythm } from "../wall";

/** One large panel, four small ones, then a lying one between them. */
export const LIVERY_WALL: Rhythm = {
  group: 8,
  phone: [
    { shape: "lying", at: 1 },
    { shape: "lying", at: 6 },
    { shape: "lying", at: 2, left: LAST },
    { shape: "lying", at: 4, left: LAST },
    { shape: "lying", at: 7, left: LAST },
  ],
  computer: [
    { shape: "big", at: 1, left: [4], turns: true },
    { shape: "lying", at: 1, left: [2, 3] },
    { shape: "lying", at: 2, left: LAST },
    { shape: "lying", at: 4, left: LAST },
    { shape: "lying", at: 6, left: [2] },
    { shape: "lying", at: 7, left: LAST },
    { shape: "band", at: 1, left: LAST },
    { shape: "band", at: 6, left: LAST },
  ],
};

/** Sizes are parts of the tile's own width (`cqi`); the first one of a pair is
 *  for a browser that does not know them. */
const LARGE = `
& .lv-stripes{display:block}
& .lv-photo{border-radius:20px}
& .lv-name{-webkit-line-clamp:3;padding-bottom:.14em;font-weight:900;line-height:1.15}
& .lv-put{position:relative;inset:auto}
& .lv-add{width:auto;padding-inline:1.6em}
& .lv-add>span{display:inline}`;
/** Parked at the tile's end over the stripes, the words at its start. */
const BESIDE = `${LARGE}
&{flex-direction:row-reverse}
& .lv-photo{flex:0 0 47%;aspect-ratio:auto;margin-inline-start:0}
& .lv-words{min-width:0}
& .lv-foot{padding-top:20px}`;

const WALL = wallCss(".lv-wall", LIVERY_WALL, {
  phone: {
    lying: `${LARGE}
& .lv-photo{aspect-ratio:1;margin-block:20px 16px;margin-inline:16px 27%}
& .lv-words{padding:0 20px 20px}
& .lv-name{max-width:86%;text-wrap:balance;font-size:34px;font-size:clamp(28px,9.2cqi,66px)}
& .lv-coin{font-size:13px}
& .lv-amount{padding-block:10px;font-size:28px}
& .lv-add,& .lv-step{height:56px;font-size:17px}
& .lv-step{min-width:132px}`,
  },
  computer: {
    lying: `&{min-height:clamp(320px,28vw,430px)}${BESIDE}
& .lv-stripes{inset-inline-end:40%;width:12%}
& .lv-photo{margin-block:20px;margin-inline-end:20px}
& .lv-words{padding:28px}
& .lv-foot{flex-direction:column;align-items:flex-start}
& .lv-name{font-size:36px;font-size:clamp(26px,5.6cqi,44px)}
& .lv-coin{padding-inline:10px;font-size:14px}
& .lv-amount{padding:11px 14px;font-size:32px}
& .lv-add,& .lv-step{height:52px;font-size:17px}
& .lv-step{min-width:132px}`,
    big: `&{min-height:520px}${LARGE}
& .lv-photo{flex:1;aspect-ratio:auto;min-height:360px;margin-block:24px 18px;margin-inline:24px 24%}
& .lv-words{flex:none;padding:0 36px 36px}
& .lv-name{max-width:88%;text-wrap:balance;font-size:56px;font-size:clamp(36px,8cqi,64px)}
& .lv-coin{padding-inline:12px;font-size:16px}
& .lv-amount{padding:12px 16px;font-size:42px}
& .lv-add,& .lv-step{height:60px;font-size:19px}
& .lv-step{min-width:150px}`,
    band: `&{min-height:clamp(420px,38vw,580px)}${BESIDE}
& .lv-stripes{inset-inline-end:42%;width:10%}
& .lv-photo{margin-block:28px;margin-inline-end:28px}
& .lv-words{padding:clamp(32px,4cqi,64px)}
& .lv-name{font-size:72px;font-size:clamp(44px,6cqi,92px)}
& .lv-coin{padding-inline:16px;font-size:20px}
& .lv-amount{padding:16px 20px;font-size:54px}
& .lv-add,& .lv-step{height:68px;font-size:21px}
& .lv-step{min-width:170px}`,
  },
});

/** The drawings; every section that uses one carries them (see paint.tsx). */
export const LIVERY_PARTS = `${behindHeader(".lv-open")}
.lv-stripes{background:linear-gradient(90deg,var(--bk-secondary) 0 40%,transparent 40% 60%,var(--bk-secondary) 60%);rotate:22deg}
.lv-plate{background:var(--bk-surface-alt);border:2.5px solid var(--bk-ink);border-radius:12px;box-shadow:0 6px 14px -6px rgb(0 0 0/.45)}
.lv-sign{box-shadow:inset 0 0 0 4px var(--bk-success),inset 0 0 0 6px currentColor}
.lv-sky::before{content:"";position:absolute;inset:0 0 -7rem;background:linear-gradient(to bottom,var(--bk-surface) calc(100% - 13rem),color-mix(in srgb,var(--bk-surface) 84%,transparent) calc(100% - 10.5rem),color-mix(in srgb,var(--bk-surface) 48%,transparent) calc(100% - 7rem),color-mix(in srgb,var(--bk-surface) 15%,transparent) calc(100% - 3.5rem),transparent)}
.lv-road{background:var(--bk-ink);clip-path:polygon(0 0,100% 0,100% 100%,0 100%)}
.lv-dash{background:repeating-linear-gradient(90deg,var(--bk-surface-alt) 0 46px,transparent 46px 92px)}
@keyframes lv-in{from{transform:translateX(var(--from,60%));opacity:0}}
@keyframes lv-drive{from{transform:translateX(0)}to{transform:translateX(92px)}}
@keyframes lv-zoom{from{transform:scale(1.14)}}
@media (prefers-reduced-motion:no-preference){
.lv-in{animation:lv-in .8s cubic-bezier(.16,.9,.25,1) both}
.lv-zoom{transform-origin:50% 75%;animation:lv-zoom 1.6s cubic-bezier(.16,.9,.25,1) both}
.lv-drive{animation:lv-drive 1.4s linear infinite}
@supports (animation-timeline:view()){
.lv-wall>:nth-child(n+3) .lv-drives{animation:lv-in linear both;animation-timeline:view(block);animation-range:entry 0% entry 75%}
}}
${WALL}${moreTileCss(".lv-wall", { ground: "var(--bk-primary)", ink: "var(--bk-on-primary)", number: "var(--bk-on-primary)", pill: "var(--bk-surface-alt)", pillInk: "var(--bk-ink)", corner: "26px", pillCorner: "10px" })}`;

/** The rest of the page, only in a store that wears this look. */
export const LIVERY_CSS = `
[data-store-root]{--bk-letter:var(--bk-primary);--bk-letter-weight:900;--t2-letter-ground:color-mix(in srgb,var(--bk-surface) 72%,var(--bk-surface-alt));--t2-corner:16px;--t2-button:16px;--t2-pick:12px;--t2-card:16px;--t2-tile:var(--bk-surface-alt);--t2-edge:var(--bk-ink);--t2-picked:var(--bk-primary);--t2-picked-edge:var(--bk-ink);--t2-on-picked:var(--bk-on-primary);--t2-stage:28px;--t2-thumb:14px;--t2-bar:80px;--t2-gap:20px}
:has(>[data-section-type="shop_promises"]:last-child)+[data-section-type="site_footer"]>footer{margin-top:0}
[data-store-root]{background:var(--bk-surface)}
[data-pdp-info-plain] h1{font-size:clamp(36px,11vw,68px);line-height:1.12;font-weight:900}
[data-pdp-info-plain] h1+div{margin-top:.75rem}
[data-pdp-info-plain] h1+div>bdi{font-size:clamp(28px,7.5vw,42px);font-weight:900}
[data-section-type="pdp_gallery"] img${CUT_OUT}{mix-blend-mode:multiply}
${PRODUCT_PAGE_CSS}
${OPEN_ORDER_FORM}
`;
