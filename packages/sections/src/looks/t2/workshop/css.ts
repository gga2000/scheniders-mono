// Workshop's page-wide skin: the pegboard, the hook, the tape measure and
// the warning stripes.

import { FILLS_BOX } from "../kit";
import { CUT_OUT, FOOT_UNDER_PROMISES, keepsShape, PRODUCT_PAGE_CSS, STAGE_CROP, STAGE_PHOTO } from "../page-skin";
import { evenWallCss, moreTileCss, ON_PHONE } from "../wall";
import { TOOLS } from "./tools";

/** One hole in the steel, lit from the upper left: its depth, the wall the light
 *  reaches, its lit lower lip and the shade of its upper one. Dark on every ground. */
const hole = (r: number): string => {
  const ring = (at: string, colour: string, size: number, soft: number) => `radial-gradient(circle at ${at},${colour} 0 ${(r * size).toFixed(1)}px,transparent ${(r * size + soft).toFixed(1)}px)`;
  return [
    ring("48.6% 47.8%", "color-mix(in srgb,var(--bk-surface) 12%,#000)", 0.8, 0.7),
    ring("50% 50%", "color-mix(in srgb,var(--bk-surface) 42%,#000)", 1, 0.6),
    ring("51.6% 52.6%", "rgb(255 255 255/.72)", 1.14, 0.9),
    ring("48.2% 47.4%", "rgb(0 0 0/.2)", 1.1, 1.3),
  ].join(",");
};

/** The black hook a print hangs from. */
const HOOK = "background:linear-gradient(90deg,var(--bk-ink),color-mix(in srgb,var(--bk-ink) 55%,var(--bk-surface)) 45%,var(--bk-ink));box-shadow:0 3px 3px rgb(0 0 0/.3)";

/** The round head of a steel pin. */
const STEEL = "radial-gradient(circle at 37% 30%,#fbfcfc 0 9%,#c3c9ce 30%,#7c848b 66%,#3f454b)";

/** The drawings; every section that uses one carries them (see paint.tsx). */
export const WORKSHOP_PARTS = `
.ws-board{background-color:var(--bk-surface);background-image:${hole(3)};background-size:28px 28px;background-position:50% 0}
/* Over the top edge of what hangs in a square box: a print starts 6% down, an example tool 6.9%. */
.ws-hook{position:absolute;left:50%;top:calc(6.9% - 10px);width:9px;height:16px;margin-left:-4.5px;border-radius:2px 2px 5px 5px;${HOOK}}
/* The steel pins an example tool rests on (see tools.ts). */
.ws-pin{position:absolute;width:max(7px,2.3%);aspect-ratio:1;translate:-50% -50%;border-radius:50%;background:${STEEL};box-shadow:0 0 0 .5px rgb(0 0 0/.35),2px 4px 3px rgb(0 0 0/.42)}
/* A cut-out tool throws its own shadow on the board: close and hard where it touches, wide and soft below. */
.ws-cut{filter:drop-shadow(0 2px 1.5px rgb(0 0 0/.34)) drop-shadow(3px 15px 11px rgb(0 0 0/.27))}
.ws-hazard{background:repeating-linear-gradient(-45deg,var(--bk-button-on-ink) 0 22px,var(--bk-ink) 22px 44px)}
.ws-tape{color:var(--bk-words-on-ink-button);background-color:var(--bk-button-on-ink);background-image:linear-gradient(currentColor,currentColor),repeating-linear-gradient(90deg,currentColor 0 1.5px,transparent 1.5px 50px),repeating-linear-gradient(90deg,currentColor 0 1px,transparent 1px 10px);background-size:100% 1.5px,100% 11px,100% 6px;background-position:0 100%,0 100%,0 100%;background-repeat:no-repeat}
.ws-tag{background:var(--bk-surface-alt);clip-path:polygon(18px 0,calc(100% - 18px) 0,100% 18px,100% 100%,0 100%,0 18px)}
.ws-tag:before{content:"";position:absolute;top:7px;left:50%;width:11px;height:11px;margin-left:-5.5px;border-radius:50%;background:var(--bk-ink);box-shadow:0 0 0 3px var(--bk-primary)}
/* A shop's own photo: printed on paper and hung, never laid bare on the board. */
.ws-print{background:color-mix(in srgb,var(--bk-surface-alt) 30%,white);box-shadow:0 1px 1px rgb(0 0 0/.22),0 14px 20px -12px rgb(0 0 0/.5)}
@keyframes ws-swing{0%{transform:rotate(var(--sw,8deg))}30%{transform:rotate(calc(var(--sw,8deg)*-.55))}60%{transform:rotate(calc(var(--sw,8deg)*.25))}82%{transform:rotate(calc(var(--sw,8deg)*-.1))}}
@keyframes ws-pull{from{transform:translateX(var(--rest,70%))}}
@media (prefers-reduced-motion:no-preference){
.group:hover .ws-print{transform-origin:50% 0;animation:ws-swing 1.1s ease-out}
.group .ws-cut{transition:transform .32s cubic-bezier(.2,.9,.25,1)}
.group:hover .ws-cut{transform:translateY(-1.5%) scale(1.035)}
@supports (animation-timeline:scroll()){
.ws-pull{animation:ws-pull linear both;animation-timeline:scroll(root)}
}}
${evenWallCss(".ws-wall")}
${ON_PHONE}{
.ws-wall>:last-child:nth-child(odd){grid-column:1/-1;justify-self:center;width:50%}
.ws-wall>:first-child:last-child{width:78%}
}
${moreTileCss(".ws-wall", { ground: "var(--bk-primary)", ink: "var(--bk-on-primary)", number: "var(--bk-on-primary)", pill: "var(--bk-ink)", pillInk: "var(--bk-primary-on-ink)", corner: "0", pillCorner: "4px" })}.ws-wall>[data-load-more]{margin:16px 8px 0;clip-path:polygon(18px 0,calc(100% - 18px) 0,100% 18px,100% 100%,0 100%,0 18px)}
`;

/** A window wide enough for the line beside the wall: a computer's, and a phone's on its side. */
const WIDE_WALL = "(min-width:1024px),(min-width:600px) and (orientation:landscape)";
/** The opening's steel wall. On a phone it is a rack that slides under the finger,
 *  on a computer one sheet that runs off the window's edge. --S is the square a
 *  tool hangs in, --W and --H the computer's wall, --tw and --th the line's box.
 *  From the wall to the eye: the steel, the painted places, the holes, the tools,
 *  the pins that hold them, and the one in the hand. */
export const TOOL_WALL = `
.ws-open{--S:max(208px,min(88vw,calc(100svh - var(--t2-over,0px) - 238px - var(--th) - var(--more,0px))));--tw:calc(100vw - 36px);--th:clamp(92px,20svh,170px)}
.ws-room{position:relative}
.ws-say{padding:18px 18px 6px}
.ws-line{font-size:clamp(32px,${FILLS_BOX},38vw);line-height:var(--lead)}
.ws-rack{overflow:auto hidden;overscroll-behavior-x:contain;scroll-snap-type:x mandatory;scrollbar-width:none;padding-top:20px}
.ws-rack::-webkit-scrollbar{display:none}
.ws-sheet{position:relative;isolation:isolate;display:flex;gap:calc(.11*var(--S));width:max-content;min-width:100%;padding:14px 18px 84px}
.ws-sheet::after{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(172deg,rgb(255 255 255/.55),transparent 46%,rgb(0 0 0/.08)),color-mix(in srgb,var(--bk-surface) 72%,white);box-shadow:inset 0 2px 0 rgb(255 255 255/.9),0 -1px 0 rgb(0 0 0/.18),0 -12px 22px -14px rgb(0 0 0/.4)}
.ws-sheet::before{content:"";position:absolute;inset:0;z-index:1;pointer-events:none;background-image:${hole(4.4)};background-size:32px 32px}
.ws-item{--side:var(--S);--rise:1%;position:relative;flex:none;width:calc(var(--wide)*var(--side));height:var(--S);scroll-snap-align:center;-webkit-tap-highlight-color:transparent}
.ws-item.is-print{--side:calc(.94*var(--S))}
.ws-square{position:absolute;top:0;left:calc(var(--from)*-1*var(--side));width:var(--side);height:var(--side)}
.ws-place{position:absolute;inset:0;z-index:0;background:var(--bk-primary);-webkit-mask:var(--shape) 0 0/100% 100% no-repeat;mask:var(--shape) 0 0/100% 100% no-repeat}
.is-print .ws-place{inset:3.6% 1.6% -.4%;border-radius:3px;-webkit-mask:none;mask:none}
.ws-tool{position:absolute;inset:0;z-index:2;transform-origin:50% 12%}
.ws-shade{position:absolute;inset:0;z-index:-1;opacity:0;filter:blur(calc(.03*var(--side)));transform:translate(8%,15%)}
.ws-shade>span{position:absolute;inset:0;background:#000;-webkit-mask:var(--shape) 0 0/100% 100% no-repeat;mask:var(--shape) 0 0/100% 100% no-repeat}
.is-print .ws-shade>span{inset:6% 4% 2%;-webkit-mask:none;mask:none}
.ws-item :is(.ws-hook,.ws-pin){z-index:3}
.is-up .ws-tool{z-index:5;transform:translate(0,var(--rise)) rotate(var(--turn)) scale(1.12)}
.is-up .ws-shade{opacity:.4}
.ws-act{position:absolute;inset:auto 16px 16px;z-index:6}
.ws-bare .ws-act{position:static;margin:14px 16px 28px}
.ws-button{box-shadow:0 16px 26px -12px rgb(0 0 0/.55)}
@keyframes ws-home{0%{transform:translate(0,var(--rise)) rotate(var(--turn)) scale(1.12);animation-timing-function:cubic-bezier(.5,0,.8,.3)}30%{transform:rotate(calc(var(--turn)*-.26))}54%{transform:rotate(calc(var(--turn)*.13))}78%{transform:rotate(calc(var(--turn)*-.05))}}
@keyframes ws-shade{from{opacity:.4}}
@keyframes ws-over{from{z-index:5}}
@keyframes ws-turned{from{transform:perspective(700px) rotateX(-80deg)}}
@media (prefers-reduced-motion:no-preference){
.ws-tool{transition:transform .42s cubic-bezier(.2,.9,.25,1)}
.ws-shade{transition:opacity .3s ease-out}
.ws-home{animation:ws-home 1.1s ease-out backwards,ws-over .32s step-end backwards}
.ws-home .ws-shade{animation:ws-shade .33s ease-in backwards;animation-delay:inherit}
.ws-turned{transform-origin:50% 0;animation:ws-turned .34s cubic-bezier(.2,.9,.25,1)}
}
@media ${WIDE_WALL}{
.ws-open{--H:clamp(300px,calc(100svh - var(--t2-over,0px) - 100px),900px);--W:min(61vw,calc(1.12*var(--H)));--side-room:clamp(20px,2.8vw,40px);--tw:calc(min(100vw,96rem) - var(--W) - 2.6*var(--side-room));--th:calc(.52*var(--H))}
.ws-room{display:grid;grid-template:1fr auto auto 1fr/minmax(0,1fr) var(--W);column-gap:calc(1.6*var(--side-room));height:var(--H);max-width:96rem;margin-inline:auto;padding-inline-start:var(--side-room)}
.ws-say{grid-area:2/1;padding:0}
.ws-line{font-size:clamp(28px,${FILLS_BOX},230px)}
.ws-rack{grid-area:1/2/5/3;overflow:visible;padding:0}
.ws-sheet{display:block;width:100%;height:100%;padding:0}
.ws-sheet::before,.ws-sheet::after{inset-inline-end:min(0px,calc((96rem - 100vw)/2))}
.ws-sheet::after{box-shadow:inset 0 0 0 1.5px rgb(255 255 255/.8),0 0 0 1px rgb(0 0 0/.16),0 10px 34px -6px rgb(0 0 0/.38)}
.ws-sheet::before{background-size:38px 38px}
.ws-item,.ws-item.is-print{--side:calc(var(--size)*var(--W));position:absolute;top:var(--y);left:calc(var(--x) + var(--from)*var(--side));height:var(--side)}
.ws-item.is-low{--rise:-9%}
.ws-act{grid-area:3/1;position:static;max-width:460px;margin-top:clamp(14px,3.4vh,30px)}
}
`;

/** On the product page a shop's own photo is a paper print, `edge` its white. */
const print = (edge: string) => `border-radius:1px;background-color:var(--bk-surface-alt);box-shadow:0 0 0 ${edge} var(--bk-surface-alt),0 1px 1px ${edge} rgb(0 0 0/.22),0 14px 18px -2px rgb(0 0 0/.3)`;

/** The product page's frame round one of our example tools. */
const HELD = '[data-gallery-stage]>div>div:has(img[src*="t2_workshop"])';

/** The rest of the page, only in a store that wears this look. */
export const WORKSHOP_CSS = `
[data-store-root]{--t2-own:1.1;--bk-letter:var(--bk-primary);--bk-letter-weight:900;--t2-letter-ground:none;--t2-corner:4px;--t2-button:4px;--t2-pick:4px;--t2-card:4px;--t2-tile:var(--bk-surface-alt);--t2-edge:var(--bk-ink);--t2-picked:var(--bk-primary);--t2-picked-edge:var(--bk-ink);--t2-on-picked:var(--bk-on-primary);--t2-stage:3px;--t2-thumb:3px;--t2-bar:100px;--t2-gap:28px}
${FOOT_UNDER_PROMISES}
[data-store-root]{background:var(--bk-surface)}
[data-pdp-info-plain] h1{font-size:clamp(32px,9.5vw,58px);line-height:1.4;font-weight:900}
/* The price hangs on the same card tag as on the wall. */
[data-pdp-info-plain]>div>bdi{position:relative;padding-block:5px;padding-inline:44px 20px;font-size:clamp(28px,7.5vw,42px);font-weight:900;line-height:1.5;color:var(--bk-ink);background:var(--bk-surface-alt);clip-path:polygon(0 0,calc(100% - 16px) 0,100% 16px,100% calc(100% - 16px),calc(100% - 16px) 100%,0 100%)}
:lang(en) [data-pdp-info-plain]>div>bdi{clip-path:polygon(16px 0,100% 0,100% 100%,16px 100%,0 calc(100% - 16px),0 16px)}
[data-pdp-info-plain]>div>bdi::before{content:"";position:absolute;inset-inline-start:17px;top:50%;width:11px;height:11px;margin-top:-5.5px;border-radius:50%;background:var(--bk-ink);box-shadow:0 0 0 3px var(--bk-primary)}
/* This title font's equal-width digits stand far apart. */
[data-store-root] .tabular-nums{font-variant-numeric:normal}
[data-section-type="pdp_gallery"]{background-color:var(--bk-surface);background-image:${hole(3)};background-size:28px 28px}
[data-section-type="pdp_gallery"] section{position:relative;padding:28px 14px 20px}
/* Without a photo a sheet of paper hangs there, from one hook. */
[data-gallery-stage]{padding:10px;background-color:var(--bk-surface-alt);box-shadow:0 1px 1px rgb(0 0 0/.22),0 18px 26px -16px rgb(0 0 0/.55)}
[data-section-type="pdp_gallery"] section:not(:has(img))::before,${STAGE_PHOTO}:has(img:not(${CUT_OUT}))::before{content:"";position:absolute;z-index:1;top:2px;left:50%;width:11px;height:20px;margin-left:-5.5px;border-radius:2px 2px 6px 6px;pointer-events:none;${HOOK}}
[data-section-type="pdp_gallery"] section:not(:has(img))::before{top:16px}
/* An example tool hangs bare, on its painted place and its own pins, as on the opening's wall. */
[data-gallery-stage]:has(img){padding:0;background-color:transparent;box-shadow:none}
${HELD}{container-type:size;--pin:#fbfcfc 0 .2cqmin,#c3c9ce .5cqmin,#7c848b .95cqmin,#3f454b 1.2cqmin,transparent 1.25cqmin}
/* Its shadow ends inside the 7% of free room round it. */
${HELD} img{filter:drop-shadow(0 .4cqmin .25cqmin rgb(0 0 0/.34)) drop-shadow(.7cqmin 2.2cqmin 1.7cqmin rgb(0 0 0/.3))}
${HELD}::before,${HELD}::after{content:"";position:absolute;inset:0;pointer-events:none}
${HELD}::before{background:var(--bk-primary);-webkit-mask:var(--place) 50%/contain no-repeat;mask:var(--place) 50%/contain no-repeat}
${HELD}::after{inset:calc(50cqh - 50cqmin) calc(50cqw - 50cqmin);background:var(--pins)}
${Object.entries(TOOLS)
  .map(([name, { pins }]) => `${HELD}:has([src*="${name}.webp"]){--place:url(/example-products/looks/t2_workshop/${name}-place.webp);--pins:${pins.map(([x, y]) => `radial-gradient(circle at ${x}% ${y}%,var(--pin))`).join(",")}}`)
  .join("\n")}
/* Safety yellow is a ground, never ink, on these light pages. */
:is([data-section-type="cart_line_items"],[data-section-type="cart_summary"],[data-section-type="checkout_form"],[data-section-type="checkout_order_summary"],[data-section-type="order_tracker"],[data-section-type="pdp_variants"],[data-section-type="pdp_info_block"]) .text-bk-primary{color:var(--bk-ink)}
[data-facts="plate"]{border-radius:4px}
[data-buy-button] button{border:2px solid var(--bk-ink)!important}
${PRODUCT_PAGE_CSS}
/* Every print has the shape of its photo, with the board around it. On a phone the stage takes the room of the hook and of the shadow from the section's own. */
@media (max-width:1023.98px){
[data-section-type="pdp_gallery"] section:has([data-gallery-stage] img:not(${CUT_OUT})){padding-block:14px 6px}
[data-gallery-stage]:has(img:not(${CUT_OUT})){aspect-ratio:auto;height:100vw}
${keepsShape(STAGE_PHOTO, { drawn: print("10px"), room: "24px", under: "32px", crop: STAGE_CROP })}
}
@media (min-width:1024px){${keepsShape(STAGE_PHOTO, { drawn: print("11px"), room: "24px", under: "40px" })}}
`;
