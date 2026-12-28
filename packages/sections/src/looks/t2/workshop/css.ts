// Workshop's page-wide skin: the pegboard, its steel hooks, the tape measure
// and the warning stripes.

import { foldsOver, UNFOLD } from "../fold";
import { FILLS_BOX } from "../kit";
import { CUT_OUT, FOOT_UNDER_PROMISES, keepsShape, PRODUCT_PAGE_CSS, STAGE_CROP, STAGE_PHOTO } from "../page-skin";
import { evenWallCss, LAST, moreTileCss, wallCss, type Rhythm } from "../wall";
import { PRINT_HOOK, TOOLS } from "./tools";

/** One hole in the steel, lit from the upper left: its depth, the wall the light
 *  reaches, its lit lower lip and the shade of its upper one. `dark` is how much
 *  black its depth is, in parts of 100: enough to read as a hole, and never as
 *  strong as the thin tools that hang before it. */
const hole = (r: number, dark: number): string => {
  const ring = (at: string, colour: string, size: number, soft: number) => `radial-gradient(circle at ${at},${colour} 0 ${(r * size).toFixed(1)}px,transparent ${(r * size + soft).toFixed(1)}px)`;
  const depth = (part: number) => `color-mix(in srgb,var(--bk-surface) ${Math.round(100 - dark * part)}%,#000)`;
  return [
    ring("48.6% 47.8%", depth(1), 0.8, 0.7),
    ring("50% 50%", depth(0.62), 1, 0.6),
    ring("51.6% 52.6%", "rgb(255 255 255/.72)", 1.14, 0.9),
    ring("48.2% 47.4%", `rgb(0 0 0/${(dark / 420).toFixed(2)})`, 1.1, 1.3),
  ].join(",");
};

/** The end of a steel hook, seen from the front: what hangs rests on its bend
 *  and it stands up before it. 20 by 60. */
const HOOK = `url("data:image/svg+xml,${[
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 60'>",
  "<linearGradient id='a'><stop stop-color='%232c3135'/><stop offset='.13' stop-color='%238b9399'/><stop offset='.34' stop-color='%23fff'/><stop offset='.47' stop-color='%23dde1e4'/><stop offset='.73' stop-color='%23798187'/><stop offset='1' stop-color='%23272b2f'/></linearGradient>",
  "<linearGradient id='b' x2='0' y2='1'><stop offset='.55' stop-opacity='0'/><stop offset='1' stop-opacity='.7'/></linearGradient>",
  "<rect x='.5' y='.5' width='19' height='59' rx='9.5' fill='url(%23a)'/><rect x='.5' y='.5' width='19' height='59' rx='9.5' fill='url(%23b)'/>",
  "<ellipse cx='8.4' cy='6.4' rx='4.6' ry='3.4' fill='%23fff' opacity='.85'/></svg>",
].join("")}")`;
/** How wide a hook is beside what hangs from it, and how far down its bend lies, both in parts of 100. */
const HOOK_WIDE = 2.7;
const HOOK_BEND = 74;

/** A shop's own photo is a print: its paper, and how much of that shows round it. */
const PAPER = "color-mix(in srgb,var(--bk-surface-alt) 30%,white)";
const EDGE = "clamp(5px,4cqw,13px)";

/** On a phone the tools hang in pairs, and after each pair one hangs alone, larger. */
const RHYTHM: Rhythm = {
  group: 5,
  phone: [
    { shape: "lying", at: 3, left: [3] },
    { shape: "lying", at: 3, left: LAST },
    { shape: "lying", at: 1, left: LAST },
  ],
  computer: [],
};
/** An example tool that was taken down and put back in a hurry hangs on the
 *  holes beside its painted place, a little turned. */
const BESIDE_ITS_PLACE = "translate(calc(var(--way)*4.5%),1.5%) rotate(-7deg)";
/** The one that hangs alone: its tag hangs beside it, and is long enough for a
 *  button as wide as itself. It is about half as large again as the others, with
 *  an end of it under its tag. It goes 8px into the edge of its place and no
 *  more: turned on its pins it would be wider than the screen. */
const ALONE = [
  "&{display:grid;grid-template-columns:minmax(0,59fr) minmax(0,41fr);column-gap:6px;align-items:center;padding-block:20px 12px}",
  "& .ws-tag{z-index:2;flex:none;margin-top:0;padding-top:30px}",
  "& .ws-buy{--most:27px;flex-direction:column;align-items:stretch;padding-top:6px}",
  "& .ws-cost{flex:none;padding:0 12px 12px;opacity:1!important}",
  "& .ws-put>*{width:100%}",
  "& .ws-put>*>span{display:inline}",
  "& .ws-put>.ws-step{--fold:100%}",
  "& .ws-hung{width:118%;margin-inline-start:max(-4%,-8px)}",
  "& .ws-hung:has(>.ws-spot){margin-block:-7%}",
  "& .ws-spot{display:block}",
  "& .ws-spot~div{z-index:1;pointer-events:none}",
  `& .ws-spot~div .ws-cut{transform:${BESIDE_ITS_PLACE}}`,
  `& .ws-pins{z-index:1;transform:${BESIDE_ITS_PLACE}}`,
  "& .ws-pin{rotate:7deg}",
].join("");

/** The drawings; every section that uses one carries them (see paint.tsx). */
export const WORKSHOP_PARTS = `
.ws-board{background-color:var(--bk-surface);background-image:${hole(2.8, 34)};background-size:28px 28px;background-position:50% 0}
/* What hangs from a hook rests on its bend: a print by the middle of its upper edge, 6% down the square box it hangs in (PRINT_HOOK), an example tool where tools.ts says. */
.ws-hook,.ws-pin{position:absolute;width:max(7px,${HOOK_WIDE}%);aspect-ratio:1/3;translate:-50% -${HOOK_BEND}%;border-radius:99px;background:${HOOK} 0 0/100% 100%;box-shadow:2px 5px 4px rgb(0 0 0/.38)}
.ws-hook{left:${PRINT_HOOK[0]}%;top:${PRINT_HOOK[1]}%;width:max(8px,3%)}
/* A cut-out tool throws its own shadow on the board: close and hard where it touches, wide and soft below. */
.ws-cut{filter:drop-shadow(0 2px 1.5px rgb(0 0 0/.34)) drop-shadow(3px 15px 11px rgb(0 0 0/.27))}
.ws-spot{position:absolute;inset:0;display:none;background:var(--bk-primary);-webkit-mask:var(--shape) 0 0/100% 100% no-repeat;mask:var(--shape) 0 0/100% 100% no-repeat}
.ws-hazard{background:repeating-linear-gradient(-45deg,var(--bk-button-on-ink) 0 22px,var(--bk-ink) 22px 44px)}
/* The tape is measured from the side the page is read from (--to): a short mark at every unit, a longer one at the fives, and at the tens a line across it with their number. --run is how far the page's scroll pulls it out. */
.ws-tape{--run:clamp(0px,3600px - 100vw,900px);color:var(--bk-words-on-ink-button);background-color:var(--bk-button-on-ink);background-image:${[
  "repeating-linear-gradient(var(--to),transparent 0 98.4px,currentColor 98.4px 100px)",
  "repeating-linear-gradient(var(--to),transparent 0 48.6px,currentColor 48.6px 50px)",
  "repeating-linear-gradient(var(--to),transparent 0 9px,currentColor 9px 10px)",
].join()};background-size:100% 100%,100% 12px,100% 7px;background-position:0 100%;background-repeat:no-repeat}
.ws-tape b{color:var(--bk-button-on-ink);background:var(--bk-words-on-ink-button);border-radius:2px}
/* The menu is a piece of it: ten marks a line, the fifth a longer one. */
.ws-ten::before,.ws-ten::after{content:"";position:absolute;pointer-events:none;inset-inline-end:0}
.ws-ten::before{inset-block:0 -3px;width:14px;background:repeating-linear-gradient(0deg,currentColor 0 2px,transparent 2px 10%)}
.ws-ten::after{top:50%;width:24px;height:2px;background:currentColor}
/* The steel lip at its end. */
.ws-lip{background:linear-gradient(90deg,#5d656b,#eef1f3 22%,#c9ced2 48%,#868e94 86%,#4a5055);box-shadow:0 0 5px rgb(0 0 0/.45)}
/* A tag cut from card. Its shape lies behind what it says, so that it can throw a shadow on the board. */
.ws-tag{position:relative;filter:drop-shadow(0 1px 1px rgb(0 0 0/.2)) drop-shadow(1px 6px 5px rgb(0 0 0/.2))}
.ws-tag::after{content:"";position:absolute;inset:0;z-index:-1;background:var(--bk-surface-alt);clip-path:polygon(18px 0,calc(100% - 18px) 0,100% 18px,100% 100%,0 100%,0 18px)}
.ws-tag:before,.ws-sample:before{content:"";position:absolute;z-index:1;top:7px;left:50%;width:11px;height:11px;margin-left:-5.5px;border-radius:50%;background:var(--bk-ink);box-shadow:0 0 0 3px var(--bk-primary)}
/* A material on a tag of the same card, cut from the material itself. */
.ws-sample{position:relative;display:flex;flex-direction:column;background:var(--bk-surface-alt);clip-path:polygon(12px 0,calc(100% - 12px) 0,100% 12px,100% 100%,0 100%,0 12px)}
.ws-sample:before{width:9px;height:9px;margin-left:-4.5px;box-shadow:0 0 0 2.5px var(--bk-primary),0 1px 4px 3px rgb(0 0 0/.35)}
/* The price is as large as its line has room for, and the square to buy with is the tag's lower corner. − n + lies over that line while it is in use, then folds into the count (add.client.tsx). */
.ws-buy{--put:48px;--most:22px}
.ws-put,.ws-put>*{height:var(--put)}
.ws-put>*{width:var(--put)}
.ws-price{font-size:min(var(--most),calc((100cqi - 12px - 11px*var(--unit))/var(--ems)))}
${foldsOver({ steps: ".ws-put>.ws-step", row: ".ws-buy", under: ".ws-cost", count: "var(--put)" })}
@media (min-width:1024px){.ws-buy{--put:60px;--most:30px}}
/* A shop's own photo: printed on paper and hung, never laid bare on the board. */
.ws-print{position:absolute;inset:6% 4% 2%;background:${PAPER};box-shadow:0 1px 1px rgb(0 0 0/.22),0 14px 20px -12px rgb(0 0 0/.5)}
.ws-paper{position:absolute;inset:4%;overflow:hidden}
.ws-hung .ws-print:has([data-photo-frame]){background:none;box-shadow:none}
.ws-hung .ws-paper{inset:0}
${keepsShape(".ws-hung .ws-paper", { drawn: `background-color:${PAPER};box-shadow:0 0 0 ${EDGE} ${PAPER},0 1px 1px ${EDGE} rgb(0 0 0/.22),0 14px 18px -2px rgb(0 0 0/.32)`, room: EDGE, crop: 0.12 })}
@keyframes ws-swing{0%{transform:rotate(var(--sw,8deg))}30%{transform:rotate(calc(var(--sw,8deg)*-.55))}60%{transform:rotate(calc(var(--sw,8deg)*.25))}82%{transform:rotate(calc(var(--sw,8deg)*-.1))}}
@keyframes ws-run{to{transform:translateX(calc(var(--way)*var(--run)))}}
${UNFOLD}
@media (prefers-reduced-motion:no-preference){
.group:hover .ws-print{transform-origin:50% 0;animation:ws-swing 1.1s ease-out}
.group .ws-cut{transition:transform .32s cubic-bezier(.2,.9,.25,1)}
.group:hover .ws-cut{transform:translateY(-1.5%) scale(1.035)}
@supports (animation-timeline:scroll()){
.ws-tape{animation:ws-run linear both;animation-timeline:scroll(root)}
}}
${evenWallCss(".ws-wall")}
${wallCss(".ws-wall", RHYTHM, { phone: { lying: ALONE }, computer: {} })}
${moreTileCss(".ws-wall", { ground: "var(--bk-primary)", ink: "var(--bk-on-primary)", number: "var(--bk-on-primary)", pill: "var(--bk-ink)", pillInk: "var(--bk-primary-on-ink)", corner: "0", pillCorner: "4px" })}.ws-wall>[data-load-more]{margin:16px 8px 0;clip-path:polygon(18px 0,calc(100% - 18px) 0,100% 18px,100% 100%,0 100%,0 18px)}
`;

/** A window wide enough for the line beside the wall: a computer's, and a phone's on its side. */
const WIDE_WALL = "(min-width:1024px),(min-width:600px) and (orientation:landscape)";
const STEEL = "color-mix(in srgb,var(--bk-surface) 72%,white)";
const LIT = "linear-gradient(172deg,rgb(255 255 255/.55),transparent 46%,rgb(0 0 0/.08))";
/** The opening's steel wall. On a phone it is a rack that slides under the finger,
 *  on a computer one sheet that runs off the window's edge. --S is the square a
 *  tool hangs in, --W and --H the computer's wall, --tw and --th the line's box.
 *  From the wall to the eye: the steel, the painted places, the holes, the tools,
 *  the hooks that hold them, and the one in the hand. A tool at home covers its
 *  painted place. The first one hangs half off it (.is-off, to the side --way
 *  points to), until the shopper takes a tool. A shop's own photo hangs as a print
 *  in the photo's shape (--photo-shape, once it is known), 92% of the square at
 *  most, and so does its painted place. An upright one gives up 12% to be wider. */
export const TOOL_WALL = `
.ws-open{--S:max(208px,min(88vw,calc(100svh - var(--t2-over,0px) - 238px - var(--th) - var(--more,0px))));--tw:calc(100vw - 32px);--th:clamp(92px,20svh,170px)}
.ws-room{position:relative}
.ws-say{padding:18px 16px 6px}
.ws-line{margin-inline-start:var(--out);font-size:clamp(32px,${FILLS_BOX},38vw);line-height:var(--lead)}
/* On a phone the wall itself stands still, from edge to edge; its holes and its tools move. */
.ws-rack{overflow:auto hidden;overscroll-behavior-x:contain;scroll-snap-type:x mandatory;scrollbar-width:none;padding-top:20px;background:linear-gradient(rgb(0 0 0/.18) 0 0) 0 19px/100% 1px no-repeat,linear-gradient(rgb(255 255 255/.9) 0 0) 0 20px/100% 2px no-repeat,linear-gradient(to top,rgb(0 0 0/.17),rgb(0 0 0/.06) 45%,transparent) 0 0/100% 20px no-repeat,${LIT} 0 20px/100% calc(100% - 20px) no-repeat,linear-gradient(${STEEL} 0 0) 0 20px/100% calc(100% - 20px) no-repeat}
.ws-rack::-webkit-scrollbar{display:none}
.ws-sheet{position:relative;isolation:isolate;overflow-x:clip;display:flex;gap:calc(.08*var(--S));width:max-content;min-width:100%;padding:14px 16px 84px}
.ws-sheet::before{content:"";position:absolute;inset:0;z-index:1;pointer-events:none;background-image:${hole(4.2, 58)};background-size:32px 32px}
.ws-item{--side:var(--S);--rise:1%;--hand:translate(0,var(--rise)) rotate(var(--turn)) scale(1.12);--off:translate(calc(var(--way)*8%),2.4%) rotate(-8deg) scale(1.02);position:relative;flex:none;width:calc(var(--wide)*var(--side));height:var(--S);scroll-snap-align:center;-webkit-tap-highlight-color:transparent}
.ws-item.is-print{--ratio:min(1.136*var(--photo-shape,.766),max(1,var(--photo-shape,.766)));--w:calc(.92*min(1,var(--ratio)));--h:calc(.92*min(1,1/var(--ratio)));--wide:calc(var(--w) + .06);--from:calc(.47 - var(--w)/2);--side:calc(.94*var(--S));--off:translate(calc(var(--way)*3%),3.5%) rotate(-4deg)}
.ws-item+.is-print{margin-inline-start:calc(-.05*var(--S))}
.ws-square{position:absolute;top:0;left:calc(var(--from)*-1*var(--side));width:var(--side);height:var(--side)}
.ws-place{position:absolute;inset:0;z-index:0;opacity:0;background:var(--bk-primary);-webkit-mask:var(--shape) 0 0/100% 100% no-repeat;mask:var(--shape) 0 0/100% 100% no-repeat}
.is-print :is(.ws-print,.ws-place,.ws-shade>span){inset:6% auto auto calc(50% - 50%*var(--w));width:calc(100%*var(--w));height:calc(100%*var(--h));-webkit-mask:none;mask:none}
:is(.is-up,.is-off,.is-gone) .ws-place{opacity:1}
.ws-tool{position:absolute;inset:0;z-index:2;transform-origin:50% 12%}
.ws-shade{position:absolute;inset:0;z-index:-1;opacity:0;filter:blur(calc(.03*var(--side)));transform:translate(8%,15%)}
.ws-shade>span{position:absolute;inset:0;background:#000;-webkit-mask:var(--shape) 0 0/100% 100% no-repeat;mask:var(--shape) 0 0/100% 100% no-repeat}
.ws-item :is(.ws-hook,.ws-pins){z-index:3}
.is-up .ws-tool{z-index:5;transform:var(--hand)}
.is-up .ws-shade{opacity:.4}
.is-off .ws-tool{z-index:5;transform:var(--off)}
.is-off .ws-shade{opacity:.34}
/* In the cart: a tag hangs on the hook by its eyelet (12.5px down), before a print, or over the empty place of a tool. */
.is-gone .ws-tool{opacity:0;transform:var(--hand)}
.is-print .ws-taken~.ws-hook{z-index:6}
.ws-taken{position:absolute;z-index:5;left:var(--at);top:var(--down);translate:-50% -12.5px;transform-origin:50% 12.5px;transform:rotate(-4deg)}
.is-tool .ws-taken{z-index:2}
.ws-taken>.ws-tag{padding:27px 15px 9px;font-size:clamp(15px,1.25vw,19px);line-height:1.6}
.ws-act{position:absolute;inset:auto 16px 16px;z-index:6}
.ws-bare .ws-act{position:static;margin:14px 16px 28px}
.ws-button{box-shadow:0 16px 26px -12px rgb(0 0 0/.55)}
@keyframes ws-home{0%{transform:var(--start,var(--hand));animation-timing-function:cubic-bezier(.5,0,.8,.3)}30%{transform:rotate(calc(var(--turn)*-.26))}54%{transform:rotate(calc(var(--turn)*.13))}78%{transform:rotate(calc(var(--turn)*-.05))}}
@keyframes ws-shade{from{opacity:.4}}
@keyframes ws-over{from{z-index:5}}
@keyframes ws-paint{from{opacity:1}}
/* The first tool goes home before the others, and comes half off its hooks again. */
@keyframes ws-offer{0%{transform:var(--hand);animation-timing-function:cubic-bezier(.5,0,.8,.3)}13%{z-index:2;transform:rotate(calc(var(--turn)*-.26))}23%{transform:rotate(calc(var(--turn)*.13))}33%{transform:rotate(calc(var(--turn)*-.05))}43%,64%{z-index:2;transform:none;animation-timing-function:cubic-bezier(.3,1.2,.4,1)}65%{z-index:5}}
@keyframes ws-offer-shade{0%{opacity:.4}13%,64%{opacity:0}}
@keyframes ws-turned{from{transform:perspective(700px) rotateX(-80deg)}}
@media (prefers-reduced-motion:no-preference){
.ws-tool{transition:transform .42s cubic-bezier(.2,.9,.25,1),opacity .2s}
.ws-taken{animation:ws-swing .9s ease-out}
.ws-shade{transition:opacity .3s ease-out}
.is-home .ws-tool{animation:ws-home 1.1s ease-out var(--after) backwards,ws-over .33s step-end var(--after) backwards}
.is-home .ws-shade{animation:ws-shade .33s ease-in var(--after) backwards}
.is-home .ws-place{animation:ws-paint .33s step-end var(--after) backwards}
.is-off .ws-tool{animation:ws-offer 2.6s ease-out var(--after) backwards}
.is-off .ws-shade{animation:ws-offer-shade 2.6s ease-in-out var(--after) backwards}
.ws-turned{transform-origin:50% 0;animation:ws-turned .34s cubic-bezier(.2,.9,.25,1)}
}
@media ${WIDE_WALL}{
.ws-open{--H:clamp(300px,calc(100svh - var(--t2-over,0px) - 100px),900px);--W:min(61vw,calc(1.12*var(--H)));--side-room:clamp(20px,2.8vw,40px);--tw:calc(min(100vw,96rem) - var(--W) - 2.6*var(--side-room));--th:calc(.52*var(--H))}
.ws-room{display:grid;grid-template:1fr auto auto 1fr/minmax(0,1fr) var(--W);column-gap:calc(1.6*var(--side-room));height:var(--H);max-width:96rem;margin-inline:auto;padding-inline-start:var(--side-room)}
.ws-say{grid-area:2/1;padding:0}
.ws-line{font-size:clamp(28px,${FILLS_BOX},230px)}
.ws-rack{grid-area:1/2/5/3;overflow:visible;padding:0;background:none}
.ws-sheet{overflow:visible;display:block;width:100%;height:100%;padding:0}
.ws-sheet::before,.ws-sheet::after{inset-inline-end:min(0px,calc((96rem - 100vw)/2))}
.ws-sheet::after{content:"";position:absolute;inset-block:0;inset-inline-start:0;z-index:-1;background:${LIT},${STEEL};box-shadow:inset 0 0 0 1.5px rgb(255 255 255/.8),0 0 0 1px rgb(0 0 0/.16),0 10px 34px -6px rgb(0 0 0/.38)}
.ws-sheet::before{background-size:38px 38px}
.ws-item,.ws-item.is-print{--side:calc(var(--size)*var(--W));margin:0;position:absolute;top:var(--y);left:calc(var(--x) + var(--from)*var(--side));height:var(--side)}
.ws-item.is-low{--rise:-9%}
.ws-act{grid-area:3/1;position:static;max-width:460px;margin-top:clamp(14px,3.4vh,30px)}
}
`;

/** On the product page a shop's own photo is a paper print, `edge` its white. */
const print = (edge: string) => `border-radius:1px;background-color:var(--bk-surface-alt);box-shadow:0 0 0 ${edge} var(--bk-surface-alt),0 1px 1px ${edge} rgb(0 0 0/.22),0 14px 18px -2px rgb(0 0 0/.3)`;

/** A hook on a square picture, its bend at x and y in parts of 100: one layer of a background. */
const hookAt = (x: number, y: number): string => {
  const tall = HOOK_WIDE * 3;
  const place = (at: number, before: number, size: number) => `${(((at - before) / (100 - size)) * 100).toFixed(2)}%`;
  return `${HOOK} ${place(x, HOOK_WIDE / 2, HOOK_WIDE)} ${place(y, (tall * HOOK_BEND) / 100, tall)}/${HOOK_WIDE}% auto no-repeat`;
};

/** The product page's frame round one of our example tools. */
const HELD = '[data-gallery-stage]>div>div:has(img[src*="t2_workshop"])';

/** The rest of the page, only in a store that wears this look. */
export const WORKSHOP_CSS = `
[data-store-root]{--t2-name:clamp(32px,9.5vw,58px);--t2-own:1.1;--bk-letter:var(--bk-primary);--bk-letter-weight:900;--t2-letter-ground:none;--t2-corner:4px;--t2-button:4px;--t2-pick:4px;--t2-card:4px;--t2-tile:var(--bk-surface-alt);--t2-edge:var(--bk-ink);--t2-picked:var(--bk-primary);--t2-picked-edge:var(--bk-ink);--t2-on-picked:var(--bk-on-primary);--t2-stage:3px;--t2-thumb:3px;--t2-bar:100px;--t2-gap:28px}
${FOOT_UNDER_PROMISES}
[data-store-root]{background:var(--bk-surface)}
[data-pdp-info-plain] h1{line-height:1.4;font-weight:900}
/* The price hangs on the same card tag as on the wall. */
[data-pdp-info-plain]>div>bdi{position:relative;padding-block:5px;padding-inline:44px 20px;font-size:clamp(28px,7.5vw,42px);font-weight:900;line-height:1.5;color:var(--bk-ink);background:var(--bk-surface-alt);clip-path:polygon(0 0,calc(100% - 16px) 0,100% 16px,100% calc(100% - 16px),calc(100% - 16px) 100%,0 100%)}
:lang(en) [data-pdp-info-plain]>div>bdi{clip-path:polygon(16px 0,100% 0,100% 100%,16px 100%,0 calc(100% - 16px),0 16px)}
[data-pdp-info-plain]>div>bdi::before{content:"";position:absolute;inset-inline-start:17px;top:50%;width:11px;height:11px;margin-top:-5.5px;border-radius:50%;background:var(--bk-ink);box-shadow:0 0 0 3px var(--bk-primary)}
/* This title font's equal-width digits stand far apart. */
[data-store-root] .tabular-nums{font-variant-numeric:normal}
[data-section-type="pdp_gallery"]{background:var(--bk-surface);background-image:${hole(2.8, 34)};background-size:28px 28px;background-repeat:round}
[data-section-type="pdp_gallery"] section{position:relative;padding:28px 16px 20px}
/* Without a photo a sheet of paper hangs there, from one hook. */
[data-gallery-stage]{padding:10px;background-color:var(--bk-surface-alt);box-shadow:0 1px 1px rgb(0 0 0/.22),0 18px 26px -16px rgb(0 0 0/.55)}
[data-section-type="pdp_gallery"] section:not(:has(img))::before,${STAGE_PHOTO}:has(img:not(${CUT_OUT}))::before{content:"";position:absolute;z-index:1;top:0;left:50%;width:8px;height:24px;margin-left:-4px;border-radius:99px;pointer-events:none;background:${HOOK} 0 0/100% 100%;box-shadow:2px 5px 4px rgb(0 0 0/.38)}
[data-section-type="pdp_gallery"] section:not(:has(img))::before{top:12px}
/* An example tool has just been taken off its hooks: they stand behind it, with its painted place. */
[data-gallery-stage]:has(img){padding:0;background-color:transparent;box-shadow:none}
${HELD}{container-type:size;isolation:isolate}
/* Its shadow ends inside the 7% of free room round it. */
${HELD} img{translate:-4cqmin 2cqmin;rotate:-8deg;scale:.97;filter:drop-shadow(0 .4cqmin .25cqmin rgb(0 0 0/.34)) drop-shadow(.7cqmin 2.2cqmin 1.7cqmin rgb(0 0 0/.3))}
${HELD}::before,${HELD}::after{content:"";position:absolute;z-index:-1;inset:0;translate:2cqmin;pointer-events:none}
${HELD}::before{background:var(--bk-primary);-webkit-mask:var(--place) 50%/contain no-repeat;mask:var(--place) 50%/contain no-repeat}
${HELD}::after{inset:calc(50cqh - 50cqmin) calc(50cqw - 50cqmin);background:var(--hooks);filter:drop-shadow(.3cqmin 1cqmin .6cqmin rgb(0 0 0/.38))}
${Object.entries(TOOLS)
  .map(([name, { pins }]) => `${HELD}:has([src*="${name}.webp"]){--place:url(/example-products/looks/t2_workshop/${name}-place.svg);--hooks:${pins.map(([x, y]) => hookAt(x, y)).join(",")}}`)
  .join("\n")}
/* Safety yellow is a ground, never ink, on these light pages. */
:is([data-section-type="cart_line_items"],[data-section-type="cart_summary"],[data-section-type="checkout_form"],[data-section-type="checkout_order_summary"],[data-section-type="order_tracker"],[data-section-type="pdp_variants"],[data-section-type="pdp_info_block"]) .text-bk-primary{color:var(--bk-ink)}
[data-facts="plate"]{border-radius:4px}
[data-section-type="product_facts"] h2{font-weight:800}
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
