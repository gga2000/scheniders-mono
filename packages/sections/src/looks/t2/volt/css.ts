// Volt's page-wide skin: silver ground, every part of the page a tile. The
// shared product, cart and order sections keep their markup; only their
// surfaces change, and only inside a store that wears this look.

import { keepsShape, OPEN_ORDER_FORM, PRODUCT_PAGE_CSS } from "../page-skin";
import { LAST, moreTileCss, wallCss, type Rhythm } from "../wall";

/** One large tile and four small ones. */
export const VOLT_WALL: Rhythm = {
  group: 5,
  phone: [
    { shape: "lying", at: 1 },
    { shape: "lying", at: 2, left: LAST },
    { shape: "lying", at: 4, left: LAST },
  ],
  computer: [
    { shape: "big", at: 1, left: [4], turns: true },
    { shape: "lying", at: 1, left: [2, 3] },
    { shape: "lying", at: 2, left: LAST },
    { shape: "lying", at: 4, left: LAST },
    { shape: "band", at: 1, left: LAST },
  ],
};

/** Sizes are parts of the tile's own width (`cqi`); the first one of a pair is
 *  for a browser that does not know them. `--len` is how long the price is. */
const LARGE = `
& .vt-name{-webkit-line-clamp:4;padding-bottom:.24em;font-family:var(--bk-font-display);font-weight:700;line-height:1.35}
& .vt-name[data-long]{--long:.78;padding-bottom:.115em;line-height:1.56}
& .vt-add{width:auto;padding-inline:1.1em}
& .vt-add>span{display:inline}
& .vt-specs{display:block}`;
const BESIDE = `${LARGE}
& .vt-photo{position:absolute;inset-block:0;inset-inline-end:0;width:54%;aspect-ratio:auto}
& .vt-put{bottom:var(--put,12px);inset-inline-end:var(--put,12px)}
& .vt-words{width:54%}
&[data-own] .vt-words{width:46%}`;

/** On a computer's large tiles a shop's photo has its own shape: over the name, or at the end of the tile. */
const PRINT = "border-radius:14px";
const OVER_NAME = keepsShape("&[data-own] .vt-photo", { drawn: PRINT, room: "12px", under: "2px", block: "center", inline: "start" });
const AT_END = keepsShape("&[data-own] .vt-photo", { drawn: PRINT, room: "12px", block: "center", inline: "end" });

const WALL = wallCss(".volt-wall", VOLT_WALL, {
  phone: {
    lying: `&{min-height:max(252px,50vw)}${BESIDE}
& .vt-words{padding-top:16px}
& .vt-name{font-size:21px;font-size:calc(clamp(20px,5.6cqi,38px)*var(--long,1))}
& .vt-specs{margin-top:10px;font-size:12.5px;line-height:2}
& .vt-price{font-size:21px;font-size:clamp(20px,calc((46cqi - 62px)/var(--len)*1.62),clamp(28px,7cqi,44px))}`,
  },
  computer: {
    lying: `&{min-height:clamp(300px,29vw,440px);--pad:28px;--put:20px}${BESIDE}${AT_END}
& .vt-words{padding:28px}
& .vt-name{font-size:30px;font-size:calc(clamp(21px,4.9cqi,36px)*var(--long,1))}
& .vt-specs{margin-top:16px;font-size:15px;line-height:2.5}
& .vt-price{font-size:32px;font-size:clamp(24px,calc((46cqi - 88px)/var(--len)*1.62),42px)}
& .vt-add,& .vt-step{height:52px;font-size:17px}`,
    big: `&{--pad:40px}${LARGE}${OVER_NAME}
& .vt-photo{flex:1;aspect-ratio:auto}
& .vt-words{flex:none;padding:24px 28px 28px}
& .vt-specs{margin-top:10px;font-size:15px;line-height:2.4}
& .vt-name{font-size:34px;font-size:calc(clamp(24px,5.2cqi,38px)*var(--long,1))}
& .vt-price{font-size:42px;font-size:clamp(30px,6.4cqi,48px)}
& .vt-add,& .vt-step{height:56px;font-size:18px}`,
    band: `&{min-height:clamp(380px,36vw,560px);--pad:36px;--put:clamp(20px,2.2cqi,32px)}${BESIDE}${AT_END}
& .vt-words{padding:clamp(28px,3.4cqi,52px)}
& .vt-name{font-size:50px;font-size:calc(clamp(34px,4.3cqi,64px)*var(--long,1));line-height:1.25}
& .vt-specs{max-width:30rem;margin-top:clamp(12px,2cqi,28px);font-size:17px;line-height:2.7}
& .vt-price{font-size:50px;font-size:clamp(34px,4.2cqi,62px)}
& .vt-add,& .vt-step{height:60px;font-size:19px}`,
  },
});

/** The opening's flashlight. Our own photo is 3 by 4 and lies in its tile so
 *  that the phone's flash is always at the same part of it (--fx, --fy). In the
 *  dark photo over it a hole follows the finger: --x, --y, and its size --r
 *  (use-torch.ts); the words on the photo turn dark where that light falls. */
const TORCH = `
.vt-slide{--dark:#07090d;--dim:color-mix(in srgb,var(--dark) 94%,var(--bk-surface-alt))}
.vt-room{container-type:size;--fx:59%;--fy:36.6%}
.vt-scene{position:absolute;left:50%;--w:max(100cqw,75cqh);top:calc((100cqh - var(--w)/.75)*var(--at,0));width:var(--w);margin-left:calc(var(--w)/-2);aspect-ratio:3/4}
@media (min-width:768px){.vt-scene{--at:.25}}
@media (min-width:1024px){.vt-scene{--at:.4}}
.vt-night{position:absolute;inset:0;overflow:hidden;background-color:var(--dark);opacity:0;pointer-events:none;--hole:radial-gradient(circle var(--r,0px) at var(--x,50%) var(--y,50%),rgb(0 0 0/.04) 0 48%,rgb(0 0 0/.42) 74%,#000 100%);-webkit-mask-image:var(--hole);mask-image:var(--hole);transition:opacity .3s ease-out}
.vt-night:empty{background-color:color-mix(in srgb,var(--dark) 94%,transparent)}
[data-lit] .vt-night{opacity:1;transition-duration:.12s}
[data-lit] .vt-room{touch-action:pan-y}
.vt-flash{position:absolute;left:var(--fx);top:var(--fy);width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:99px;cursor:pointer}
.vt-flash::before{content:"";position:absolute;inset:6px;border:2.5px solid #fff;border-radius:99px;opacity:0}
[data-lit] .vt-flash::before{display:none}
.vt-pop{position:absolute;left:var(--fx);top:var(--fy);width:170%;aspect-ratio:1;margin:-85% 0 0 -85%;border-radius:50%;background:radial-gradient(closest-side,#fff 0 4%,rgb(255 251 243/.72) 12%,rgb(255 244 226/.2) 42%,transparent 74%);opacity:0}
.vt-switch{background-color:var(--bk-surface-alt);color:var(--bk-ink);box-shadow:0 10px 26px -12px rgb(0 0 0/.5);transition:background-color .3s,color .3s}
[data-lit] .vt-switch{background-color:rgb(255 255 255/.14);color:#fff;box-shadow:inset 0 0 0 1.5px rgb(255 255 255/.34)}
.vt-hint{color:#fff;text-shadow:0 1px 10px #000}
@media (hover:hover){.vt-hint{display:none}}
.vt-words{transition:background-color .3s,color .3s}
/* In the store editor its line can be written on where it stands. */
[data-preview] .vt-words>*{pointer-events:auto}
/* As light on the letters stops at the box of their line, the box holds the dots and tails too. */
.vt-line{margin-block:-.2em;padding-block:.2em}
[data-lit] .vt-line{color:#fff}
/* The same dark as over the photo: on a phone the two make one tile. */
[data-lit] .vt-words:not(.vt-on-photo){background-color:var(--dim);color:#fff}
@media (min-width:768px){[data-lit] .vt-words{background-color:var(--dim);color:#fff}}
@media (max-width:767.98px){[data-lit] .vt-on-photo .vt-line{background:radial-gradient(circle var(--r) at calc(var(--x) - var(--ox)) calc(var(--y) - var(--oy)),var(--bk-ink) 0 68%,#fff 84%);-webkit-background-clip:text;background-clip:text;color:transparent}}
@keyframes vt-pop{from{opacity:1;transform:scale(.2)}}
@keyframes vt-ring{0%{opacity:1;transform:scale(.62)}70%,to{opacity:0;transform:scale(1.7)}}
@media (prefers-reduced-motion:no-preference){
[data-lit] .vt-pop{animation:vt-pop .8s cubic-bezier(.16,.84,.3,1)}
.vt-flash::before{animation:vt-ring 2.6s cubic-bezier(.2,.7,.3,1) infinite}
}
@media (prefers-reduced-motion:reduce){.vt-flash::before{opacity:.8}}`;

/** The drawings; every section that uses one carries them (see paint.tsx). */
export const VOLT_PARTS = `${TORCH}
@keyframes volt-in{from{opacity:0;transform:translateY(18px)}}
@keyframes volt-photo{from{transform:scale(1.08)}}
@media (prefers-reduced-motion:no-preference){
.volt-in{animation:volt-in .7s cubic-bezier(.2,.8,.2,1) both}
.volt-photo{animation:volt-photo 1.2s cubic-bezier(.2,.8,.2,1) both}
@supports (animation-timeline:view()){
.volt-rise{animation:volt-in linear both;animation-timeline:view();animation-range:entry 0% entry 45%}
}}
/* The row of categories runs to the window's edge, and this box stands closer to it than others do. */
@media (max-width:639.98px){.volt-box [data-catalog-rail]{margin-inline:-.5rem;padding-inline:.5rem}}
.volt-track{scrollbar-width:none}.volt-track::-webkit-scrollbar{display:none}
${WALL}${moreTileCss(".volt-wall", { ground: "var(--bk-ink)", ink: "var(--bk-surface)", number: "var(--bk-primary-on-ink)", pill: "var(--bk-primary)", pillInk: "var(--bk-on-primary)", corner: "24px", pillCorner: "99px" })}`;

/** The rest of the page, only in a store that wears this look. */
export const VOLT_CSS = `
[data-store-root]{--t2-own:1.2;--bk-letter:color-mix(in srgb,var(--bk-primary) 46%,var(--bk-surface-alt));--bk-letter-weight:700;--t2-letter-ground:color-mix(in srgb,var(--bk-primary) 12%,var(--bk-surface-alt));--t2-corner:20px;--t2-button:22px;--t2-pick:18px;--t2-card:22px;--t2-tile:var(--bk-surface-alt);--t2-edge:color-mix(in srgb,var(--bk-ink) 9%,transparent);--t2-picked:var(--bk-ink);--t2-on-picked:var(--bk-surface);--t2-stage:28px;--t2-thumb:16px;--t2-bar:70px;--t2-gap:0px;--t2-name-gap:28px;--t2-wide:92rem;--t2-side:1rem}
[data-store-root]{background:var(--bk-surface)}
[data-section-type="pdp_gallery"] section{padding:0 8px}
[data-section-type="pdp_gallery"] section>div{max-width:none}
[data-pdp-info-plain] h1{font-size:clamp(28px,8vw,44px);line-height:1.3;font-weight:700}
[data-pdp-info-plain]>div{margin-top:.75rem}
[data-pdp-info-plain]>div>bdi{font-size:clamp(34px,9vw,52px);line-height:max(36px,1.15em);font-weight:700}
[data-section-type="trust_strip"] li,[data-section-type="cart_line_items"] article{border-radius:20px}
@media (min-width:1024px){[data-store-root]:has([data-section-type="cart_summary"]) [data-section-type="site_footer"]{padding-top:3.5rem}}
${PRODUCT_PAGE_CSS}
${OPEN_ORDER_FORM}
[data-section-type="checkout_form"] ol+div{background-color:var(--bk-surface-alt)!important}
`;
