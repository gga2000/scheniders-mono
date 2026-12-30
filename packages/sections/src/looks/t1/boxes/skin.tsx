// =====================================================================
// The boxes look's stylesheets
// =====================================================================
// A shop made of its own shoe boxes: real card, a lid that sits a little
// proud of the front, white paper inside, and a printed label with the name, the
// price and the sizes. They stand in a room of plain light. The files under
// /looks/t1 are maps of light, not colour (hard-light over the brand's own),
// so a merchant's palette paints the boxes and the room.
//
// `BoxesStyle` dresses the look's own pieces and nothing else, because any
// store can place them; each piece prints it, and React keeps one copy a
// page. `BoxesShopStyle` dresses the shop around them (header, menu,
// footer, cart, order form) and is printed only by the look's own header
// and footer.
// =====================================================================

import { FIT_CSS } from "../../../helpers/fit";
import { catalogCss } from "../catalog.css";
import { HEARD_ONLY, PROMO_CSS } from "../page-parts";
import { pagesOpeningWith, shopCss } from "../shop.css";
import { board, box, card, FRAME, NEST, OPEN as OPENED, OPEN_TALL, PAPER, PLANK, room, wall } from "./cardboard";
import { MENU_CSS } from "./menu.css";
import { BOXES_PAGES } from "./pages.css";
import { DOTS, lead, priceIn, snug, titleFace } from "../title-face";

const ROOT = "[data-store-root]";

/** A box, closed or open, and the label on it. */
const BOXES = `
:is(.t1b-stack,.t1b-wall,[data-piece-stage=boxes]){--t1-go:var(--bk-primary);--t1-on-go:var(--bk-on-primary);--t1-sheet:var(--bk-surface-alt);--t1-opt:var(--bk-surface);--t1-photo:var(--bk-surface);--t1-title-weight:800;${FRAME}}
[data-tone=blue]{--face:var(--bk-accent)}
[data-tone=dark]{--face:var(--bk-primary)}
.t1b-lid{display:block;position:relative;z-index:1;margin-inline:-1.1%;${card("lid")};border-radius:3px 3px 4px 4px}
.t1b-front{display:block;position:relative;${card("front")};border-radius:0 0 3px 3px}
.t1b-tag{${PAPER}}
:is(.t1b-label,[data-piece-stage=boxes]) .t1-opt{border:2px solid currentColor;background:none;font-weight:700}
:is(.t1b-label,[data-piece-stage=boxes]) .t1-opt[aria-pressed=true]{border-color:var(--bk-ink);background:var(--bk-ink);color:var(--bk-surface-alt)}
:is(.t1b-label,[data-piece-stage=boxes]) .t1-opt:disabled{color:color-mix(in srgb,var(--bk-ink) 45%,var(--bk-surface-alt));border-width:1px}
`;

/** A page that opens in the room: the header lies over it. */
const OPEN = pagesOpeningWith("[data-box-stack]", "boxes");
/** The other pages that stand in the room: its wall begins behind the header,
 *  which is clear until the page scrolls. */
const ROOMS = `${ROOT}:has(>main>div:first-of-type :is([data-dressed=cart],[data-dressed=form],[data-dressed=order],[data-dressed=empty],[data-section-type=faq_contact_split] h1,[data-brand-story=plain],[data-section-type=policy_content]))`;

/** When a box is carried to the front its cardboard is stretched to the new
 *  size, and its name and price go with it in letters of their own. What only
 *  an open box has written on it goes at once, and comes when it has arrived. */
const SAID = ".t1b-open .t1b-name,[data-gave] .t1b-tag-name";
const COSTS = ".t1b-open .t1b-price,[data-gave] .t1b-tag-price";
const CARRIED = `
:is(${SAID}){view-transition-name:var(--says)}
:is(${COSTS}){view-transition-name:var(--costs)}
[data-gave] :is(.t1b-tag-name,.t1b-tag-price){view-transition-class:t1b t1b-said}
.t1b-open :is(.t1b-name,.t1b-price){view-transition-class:t1b t1b-said t1b-over}
.t1b-asks{view-transition-name:t1b-asks}
.t1b-label>.t1b-add{view-transition-name:t1b-add}
:is(.t1b-asks,.t1b-label>.t1b-add){view-transition-class:t1b-words}
`;

/** How a box is carried. */
const CARRY = "cubic-bezier(.3,1.15,.4,1)";
/** The front's share of a closed box's height; the rest is its lid. An open
 *  box is measured without a lid, so on its way it grows out of the front of
 *  the closed one, and a box that closes gets its lid on top. */
const FRONT = 0.71;

/** The opening: one box open, the others in a tower. `--w` is how wide the
 *  open box is; the piece and the paper in it are sized by it. `--bite` is how
 *  far a tall piece may reach up into the heading's last line. */
const STACK = `
.t1b-stack{--top:3.5rem;--lay:1rem;--peek:5.25rem;--bite:4vw;--away:1;--line:${lead(1)};--w:calc(100vw - 1.25rem);position:relative;isolation:isolate;overflow:clip;scroll-margin-top:var(--top);color:var(--bk-ink);${room("m", "50% 100%")}}
.t1b-stack[class*=rtl]{--away:-1}
.t1b-stack::after{content:"";position:absolute;inset:auto 0 0;z-index:-1;height:3.5rem;background:linear-gradient(transparent,var(--bk-surface))}
.t1b-stage{--h:max(calc(100svh - var(--t1-promo,0px) - var(--top) - var(--peek)),32rem);display:flex;flex-direction:column;height:var(--h);padding:var(--lay) .625rem 0}
.t1b-title{--fit-max:calc((var(--h) - var(--lay) - 12.5rem - var(--w) * .5) / var(--long) / var(--line));flex:none;font-weight:800;line-height:var(--line);text-align:center}
.t1b-title .fit{line-height:var(--line)}
.t1b-title-long{display:block}
.t1b-title-short{display:none}
.t1b-in{position:relative;z-index:1;flex:1;min-height:0;margin-top:calc(var(--bite) * -1);view-transition-name:t1b-inside}
.t1b-paper{position:absolute;inset:auto 0 0;height:min(calc(100% - var(--bite)),calc(var(--w) * ${OPEN_TALL}));background:${OPENED}}
.t1b-nest{position:absolute;inset:0;background:${NEST};pointer-events:none}
.t1b-paper,.t1b-nest{transform-origin:50% 100%}
.t1b-pair{position:absolute;inset:0;display:none;clip-path:inset(-10rem -5% 0)}
.t1b-pair[data-on]{display:block}
.t1b-pair>span{position:absolute;inset-inline:0;margin:auto}
.t1b-pair[data-cut]>span{inset-block:calc(var(--w) * -.06) calc(var(--w) * -.012);inset-inline:2%;filter:drop-shadow(calc(var(--w) * .014) calc(var(--w) * .012) calc(var(--w) * .014) rgb(18 20 38/.34))}
.t1b-pair[data-cut]:not([data-wide])>span{bottom:calc(var(--w) * -.022)}
.t1b-pair[data-cut] img{object-fit:contain;object-position:50% 100%}
.t1b-pair:not([data-cut]){clip-path:inset(-10rem -5% -1rem)}
.t1b-pair:not([data-cut])>span{bottom:-1rem;height:min(calc(100% - 1.375rem),var(--w) * .78);aspect-ratio:1;border:.5rem solid var(--bk-surface-alt);box-shadow:0 1px 2px rgb(0 0 0/.3),0 12px 22px -10px rgb(0 0 0/.55)}
.t1b-pair:not([data-cut]) img{object-fit:cover}
.t1b-open{z-index:3;flex:none;padding:.875rem .5rem .625rem;background-size:100% 112%;background-position:50% 100%;box-shadow:inset 0 2px 0 rgb(255 255 255/.35)}
.t1b-off{position:absolute!important;inset:auto 0 calc(100% - .375rem);height:1.875rem;opacity:0}
.t1b-label{display:grid;gap:.625rem;padding:.625rem .75rem .875rem}
.t1b-who{display:flex;align-items:baseline;justify-content:space-between;gap:1rem}
.t1b-name{unicode-bidi:isolate;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-size:1.25rem;font-weight:700;line-height:1.55;${DOTS}}
.t1b-price{flex:none;font-size:1.5rem;font-weight:800;line-height:1.3}
.t1b-asks{display:grid;gap:.5rem}
.t1b-label .t1-opts{display:grid;grid-template-columns:repeat(auto-fit,minmax(2.375rem,1fr));gap:.3125rem;margin:0}
.t1b-label .t1-opts:has(>:nth-child(8)){grid-template-columns:repeat(4,1fr)}
.t1b-label .t1-opts:has(>:nth-child(9)){grid-template-columns:repeat(5,1fr)}
.t1b-label .t1-opts:has(>:nth-child(11)){grid-template-columns:repeat(6,1fr)}
.t1b-label .t1-opts[data-wide]{display:flex;flex-wrap:wrap}
.t1b-label .t1-opt{min-height:2.875rem;padding-inline:.25rem;font-size:1.125rem}
.t1b-label [data-wide] .t1-opt{padding-inline:.75rem;font-size:1rem}
.t1b-label .t1-opts[data-want]{outline-offset:3px}
.t1b-add{display:flex;align-items:center;justify-content:center;gap:.5rem;min-height:3.375rem;padding-inline:1.25rem;background:var(--bk-primary);color:var(--bk-on-primary);font-size:1.1875rem;font-weight:700;white-space:nowrap;transition:background-color .15s,transform .15s}
.t1b-add:hover{background:color-mix(in srgb,var(--bk-primary) 84%,black)}
.t1b-add:active{transform:translateY(1px)}
.t1b-add:focus-visible,.t1b-name:focus-visible{outline:3px solid var(--bk-ink);outline-offset:3px}
.t1b-tower{padding:0 .8125rem 1.75rem}
.t1b-tower ul{position:relative}
.t1b-tower ul::after,.t1b-stage::after{content:"";position:absolute;z-index:-1;height:1.75rem;background:radial-gradient(closest-side,color-mix(in srgb,var(--bk-ink) 55%,transparent),transparent)}
.t1b-tower ul::after{inset:calc(100% - .875rem) -2% auto}
.t1b-hint{${HEARD_ONLY}}
.t1b-tower li{translate:calc(var(--push) * .5)}
.t1b-box{position:relative;display:grid;grid-template-rows:1fr ${FRONT * 100}%;height:6.25rem}
.t1b-box .t1b-front{display:grid;padding:.75rem 6% .625rem}
.t1b-box .t1b-tag{display:flex;align-items:center;justify-content:space-between;gap:.875rem;padding-inline:.875rem}
.t1b-tag-name{unicode-bidi:isolate;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:1;overflow:hidden;font-size:1rem;font-weight:600;line-height:1.5;${DOTS}}
.t1b-tag-price{flex:none;font-size:1.125rem;font-weight:800}
.t1b-box .t1b-lid{transition:transform .4s cubic-bezier(.3,1.6,.5,1)}
.t1b-box:focus-visible{outline:3px solid var(--bk-ink);outline-offset:3px;z-index:2}
.t1b-box{view-transition-class:t1b}
[data-gave] .t1b-box{view-transition-class:t1b t1b-shut}
.t1b-open{view-transition-class:t1b t1b-on t1b-over}
${CARRIED}::view-transition-group(t1b-inside){clip-path:inset(-100vh -150vw 0)}
::view-transition-old(t1b-inside){animation:t1b-sink .17s cubic-bezier(.45,0,1,.8) both;mix-blend-mode:normal}
::view-transition-new(t1b-inside){animation:none;mix-blend-mode:normal}
::view-transition-group(*.t1b){z-index:1;animation-duration:.4s;animation-delay:.09s;animation-timing-function:${CARRY}}
::view-transition-group(*.t1b-over){z-index:2}
::view-transition-group(*.t1b-words){z-index:3}
::view-transition-old(*.t1b){display:none}
::view-transition-new(*.t1b){animation:none;height:100%;mix-blend-mode:normal}
::view-transition-new(*.t1b-said){height:auto}
::view-transition-old(*.t1b-shut),::view-transition-old(*.t1b-on){display:block;z-index:1;height:100%;animation:t1b-melt .1s .05s both;mix-blend-mode:normal}
::view-transition-new(*.t1b-shut),::view-transition-new(*.t1b-on){transform-origin:50% 100%;animation:t1b-lidded .4s .09s ${CARRY} both}
::view-transition-new(*.t1b-on){--lidded:${FRONT}}
::view-transition-new(*.t1b-shut){--lidded:calc(1 / ${FRONT})}
::view-transition-old(*.t1b-words){animation-duration:.05s}
::view-transition-new(*.t1b-words){animation-duration:.14s;animation-delay:.3s}
::view-transition-old(root),::view-transition-new(root){animation-duration:.18s}
@media (min-height:770px) and (max-width:1023px){
.t1b-title{--line:${lead(0.9)};--fit-max:calc((var(--h) - var(--lay) - 12.5rem - var(--w) * .49) / 2.06)}
.t1b-title-long{${HEARD_ONLY}}
.t1b-title-short{display:block}
}
@media (min-width:1024px){
.t1b-stack{--top:4.5rem;--lay:1.75rem;--w:min(52vw,calc(var(--H) * 1.1));--H:clamp(33rem,calc(100svh - var(--t1-promo,0px) - var(--top)),75rem);display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr) 62vw;height:var(--H);${room("d", "50% 100%")}}
.t1b-stage{--h:var(--H);position:relative;grid-area:1/2;min-height:0;padding:calc(var(--lay) - .75rem) 2.5vw 1.75rem}
.t1b-stage::after{inset:auto 0 .75rem;width:calc(var(--w) * 1.06);margin-inline:auto}
.t1b-title{--fit-max:calc(var(--h) * .25 / var(--long))}
.t1b-in{--bite:calc(var(--h) * .07);width:var(--w);margin-inline:auto}
.t1b-pair[data-cut]>span{top:calc(var(--w) * -.05)}
.t1b-pair:not([data-cut])>span{height:min(calc(100% - var(--bite) - 1.375rem),var(--w) * .6)}
.t1b-off{height:3.5rem}
.t1b-open{width:var(--w);margin-inline:auto;padding:1.125rem .875rem .875rem}
.t1b-label{grid-template-columns:minmax(0,1fr) auto;gap:.75rem 1.25rem;padding:.75rem 1.5rem 1.125rem}
.t1b-who{grid-column:1/-1}
.t1b-name{font-size:clamp(1.375rem,2vw,2.25rem)}
.t1b-price{font-size:clamp(1.625rem,2.4vw,2.75rem)}
.t1b-tower li{translate:var(--push)}
.t1b-label .t1-opts{display:flex;flex-wrap:wrap;width:fit-content}
.t1b-label .t1-opt{min-width:max(2.75rem,min(3.35vw,4rem));min-height:max(2.75rem,min(3.35vw,4rem));font-size:clamp(1.0625rem,1.25vw,1.625rem)}
.t1b-add{grid-column:2;align-self:end;min-height:max(2.75rem,min(3.35vw,4rem));padding-inline:clamp(1.25rem,2.4vw,3.5rem);font-size:clamp(1.0625rem,1.3vw,1.75rem)}
.t1b-tower{--bh:min(max(7.75rem,6.6vw),calc((var(--H) - 10.5rem) / min(var(--n),6)));grid-area:1/1;align-self:end;width:27vw;padding:0 0 1.75rem;margin-inline-start:2.5rem}
.t1b-hint{position:static;width:auto;height:auto;clip-path:none;margin-bottom:1.25rem;font-size:clamp(1.0625rem,1.2vw,1.5rem);font-weight:500;line-height:1.6}
.t1b-box{height:var(--bh)}
.t1b-box .t1b-front{padding:.875rem 11% .75rem 8%}
.t1b-tag-name{-webkit-line-clamp:2;font-size:clamp(1rem,1.1vw,1.625rem);line-height:1.45}
.t1b-tag-price{font-size:clamp(1.125rem,1.3vw,2rem)}
.t1b-tower li:nth-child(n+7){display:none}
[data-box-stack="1"]{grid-template-columns:minmax(0,1fr)}
[data-box-stack="1"] .t1b-stage{grid-area:1/1}
}
@media (min-width:1024px) and (max-height:760px){
.t1b-pair:not([data-cut])>span{height:calc(100% - var(--bite) + .125rem)}
.t1b-open{padding:.75rem}
.t1b-label{gap:.5rem 1.25rem;padding:.5rem 1.5rem .875rem}
}
@media (min-width:1024px) and (hover:hover){
.t1b-box:hover .t1b-lid{transform:translateY(-14%) rotate(-1.8deg)}
}
@media (prefers-reduced-motion:no-preference){
.t1b-stage[data-carried]{--wait:.26s}
.t1b-off{animation:t1b-off .74s calc(.1s + var(--wait,0s)) both}
.t1b-paper,.t1b-nest{animation:t1b-rise .5s cubic-bezier(.2,.8,.3,1.2) calc(.22s + var(--wait,0s)) backwards}
.t1b-pair[data-on]>span{transform-origin:50% 100%;animation:t1b-out .8s calc(.34s + var(--wait,0s)) backwards}
}
@media (min-width:1024px) and (prefers-reduced-motion:no-preference){
.t1b-tower li{animation:t1b-drop .7s linear(0,.3 14%,1 38%,.96 46%,.94 52%,.97 60%,1 68%,.99 78%,1) backwards;animation-delay:calc((var(--n) - var(--at)) * 60ms)}
}
@keyframes t1b-off{0%{opacity:1;animation-timing-function:cubic-bezier(.3,.6,.5,1)}20%{transform:translateY(-55%) rotate(calc(var(--away) * -2.5deg));animation-timing-function:cubic-bezier(.5,0,.8,.7)}56%{transform:translate(calc(var(--away) * 16vw),-6svh) rotate(calc(var(--away) * 4deg));animation-timing-function:cubic-bezier(.3,.3,.8,.7)}99%{opacity:1}to{opacity:0;transform:translate(calc(var(--away) * 125vw),-9svh) rotate(calc(var(--away) * 14deg))}}
@keyframes t1b-rise{0%{opacity:0;transform:scaleY(.05)}10%{opacity:1}}
@keyframes t1b-sink{to{transform:translateY(100%)}}
@keyframes t1b-melt{to{opacity:0}}
@keyframes t1b-lidded{from{transform:scaleY(var(--lidded))}}
@keyframes t1b-out{0%{transform:translateY(72%) scale(.7);animation-timing-function:cubic-bezier(.2,.7,.4,1)}52%{transform:translateY(-13%) scale(1);animation-timing-function:cubic-bezier(.5,0,.8,.5)}78%{transform:translateY(1.2%) scale(1.012,.985);animation-timing-function:ease-out}to{transform:none}}
@keyframes t1b-drop{from{transform:translateY(-60svh)}}
`;

/** Our own example photos: the piece alone, with no background. */
const CUT_OUT = ':is([src*="t1_boxes%2Fp"],[src*="t1_boxes/p"])';

/** The wall of shelves: how many boxes stand on a shelf, and the board under
 *  them. A place left empty at the end keeps its board. */
const SHELF = "[data-layer=cards].t1b-shelves";

/** What an empty search offers instead: each piece on its own closed box. */
const NEAR_ROW = ".t1b-wall [data-search-wish]>div:not(:last-child) ul";
const NEAR = `${NEAR_ROW}>li`;
const NEAR_BOXES = `
${NEAR}:nth-child(n){position:relative;display:flex;background:none;padding:.75rem .3125rem var(--plank)}
${NEAR}::after{${PLANK}}
${NEAR}>a{flex:1;justify-content:flex-end;overflow:visible}
${NEAR}>a>div:first-child{z-index:1;flex:1 0 auto;width:auto;aspect-ratio:1/1.02;margin:0 7% -1px;overflow:hidden;border:.25rem solid var(--bk-surface-alt);border-bottom:0;background:var(--bk-surface-alt)!important;box-shadow:0 0 .5rem rgb(0 0 0/.28)}
${NEAR}>a>div:has(img${CUT_OUT}){aspect-ratio:1/.8;margin:0 0 -3%;overflow:visible;border:0;background:none!important;box-shadow:none}
${NEAR} img${CUT_OUT}{object-fit:contain;object-position:50% 100%;mask-image:linear-gradient(to top,transparent,#000 3.4%)}
${NEAR}>a>span{--lid:.875rem;--face:var(--bk-accent);position:relative;isolation:isolate;flex:none;min-height:6.75rem;padding:calc(var(--lid) + .6875rem) .75rem .6875rem}
${NEAR}:nth-child(even)>a>span{--face:var(--bk-primary)}
${NEAR}>a>span::before{content:"";position:absolute;inset:0;z-index:-2;${box()}}
${NEAR}>a>span::after{content:"";position:absolute;inset:calc(var(--lid) + .4375rem) .5625rem .3125rem;z-index:-1;${PAPER}}
${NEAR}>a>span>span:first-child{font-size:.8125rem;font-weight:600;line-height:1.5}
@media (min-width:1024px){
${NEAR_ROW}{padding-inline:1rem}
${NEAR}:nth-child(n){padding:1rem max(.5rem,3%) var(--plank)}
${NEAR}>a>div:has(img${CUT_OUT}){aspect-ratio:auto}
${NEAR}>a>span{--lid:2.25rem;--proud:.4375rem;min-height:9.5rem;padding:calc(var(--lid) + 1.375rem) 2rem 1.375rem}
${NEAR}>a>span::after{inset:calc(var(--lid) + .8125rem) 1.25rem .75rem}
${NEAR}>a>span>span:first-child{font-size:1.125rem}
}
@media (hover:hover){
${NEAR}>a>div:first-child{transition:transform .5s cubic-bezier(.3,1.4,.5,1)}
${NEAR}>a:hover>div:first-child{transform:translateY(-2%)}
}
`;

/** On a computer the first shelf of a catalogue stands whole on the first screen,
 *  with its labels: the pieces are as tall as leaves room for them. */
const CATALOGUE = ".t1b-shelves:not([data-layer=cards])";
const tall = (most: string) => `clamp(9.5rem,calc(100svh - 38.5rem),${most})`;
const FIRST_ROW = `
section:has(>.t1b-wall [data-catalog-rail]){padding-top:1.75rem}
.t1b-wall:has([data-catalog-rail]) .t1b-head{padding-bottom:1rem}
.t1b-wall:has([data-catalog-rail]) .t1b-big{font-size:clamp(3rem,min(5.6vw,8.8svh),7rem)}
.t1b-wall [data-catalog-tools]{margin-bottom:.5rem}
${CATALOGUE} .t1b-card{padding-top:1rem}
${CATALOGUE} .t1b-card-photo:nth-child(n){aspect-ratio:auto;height:${tall("18.8vw")}}
${CATALOGUE} .t1b-card-photo[data-wide]:nth-child(n){height:${tall("13.1vw")}}
${CATALOGUE} .t1b-card-photo:not([data-cut])>.t1b-card-piece{inset:0;width:auto;height:100%;margin-inline:auto}
`;

/** The departments are printed labels: white paper with the frame round it that
 *  the sizes on a box have, and the open one is printed in full. */
const TABS = ".t1b-wall [data-catalog-rail]";
const LABELS = `
${TABS}{padding-bottom:.375rem}
${TABS} button{border:2px solid var(--bk-ink)!important;background:var(--bk-surface-alt)!important;color:var(--bk-ink)!important;box-shadow:0 .1875rem .375rem -.125rem rgb(0 0 0/.35)}
${TABS} [aria-pressed=true]{background:var(--bk-ink)!important;color:var(--bk-surface-alt)!important}
@media (hover:hover){${TABS} button:not([aria-pressed=true]):hover{background:color-mix(in srgb,var(--bk-ink) 12%,var(--bk-surface-alt))!important}}
`;

const WALL = `
section:has(>.t1b-wall){padding-inline:0;padding-bottom:0}
.t1b-wall{--t1-tab:color-mix(in srgb,var(--bk-ink) 72%,var(--bk-surface));--t1-more:var(--bk-primary);--t1-on-more:var(--bk-on-primary);--t1-plus:var(--bk-primary);--t1-on-plus:var(--bk-on-primary);--plank:.625rem}
.t1b-wall [data-catalog-grid]>:not(.t1b-shelves){padding-inline:1rem}
${catalogCss(".t1b-wall")}
${LABELS}
${NEAR_BOXES}
.t1b-head{padding:0 1rem 1rem}
.t1b-big{font-size:clamp(2.375rem,11.6vw,3.5rem);font-weight:800;line-height:${lead(1.25)};text-wrap:balance}
.t1b-sub{max-width:34rem;margin-top:.5rem;text-wrap:balance;font-size:1rem;font-weight:500;line-height:1.6}
.t1b-shelves{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
.t1b-card,.t1b-shelves::after{position:relative;isolation:isolate;display:flex;flex-direction:column;min-width:0;padding:1.5rem .5rem var(--plank)}
.t1b-card::after{${PLANK}}
.t1b-card-photo{position:relative;flex:1 0 auto;aspect-ratio:1/.86;margin:0 2% -3.2%}
.t1b-card-photo[data-wide]{aspect-ratio:1/.6}
.t1b-card-photo>span{position:absolute;inset:0}
.t1b-card-photo>.t1b-card-piece{z-index:2;transition:transform .5s cubic-bezier(.3,1.4,.5,1),opacity .16s}
[data-cut]>.t1b-card-piece img{object-fit:contain;object-position:50% 100%;mask-image:linear-gradient(to top,transparent,#000 3.4%)}
.t1b-card-photo:not([data-cut]){aspect-ratio:1/1.02;margin:0 8% -1px}
.t1b-card-photo:not([data-cut])>.t1b-card-piece{inset:auto 0 0;aspect-ratio:1/1.02;overflow:hidden;border:.3125rem solid var(--bk-surface-alt);border-bottom:0;background:var(--bk-surface-alt);box-shadow:0 0 .5rem rgb(0 0 0/.28)}
.t1b-card-photo:not([data-cut]) img{object-fit:cover}
.t1b-card-worn{display:none}
.t1b-card-blank{display:grid;align-content:end;padding-bottom:5%;font-weight:800;line-height:${lead(1.12)}}
[data-out] .t1b-card-piece{opacity:.45;filter:grayscale(1)}
.t1b-card-box{position:relative;z-index:1;flex:none;display:flex;flex-direction:column}
.t1b-card-box::before{content:"";position:absolute;inset:40% max(-4%,-.5rem) -.375rem;z-index:-1;background:radial-gradient(closest-side,color-mix(in srgb,var(--bk-ink) 50%,transparent),transparent)}
.t1b-card .t1b-lid{flex:none;aspect-ratio:1400/150;transition:transform .4s cubic-bezier(.3,1.6,.5,1)}
.t1b-card .t1b-front{flex:1;display:grid;padding:.5rem .4375rem .4375rem}
.t1b-card-tag{display:grid;grid-template:auto auto minmax(2.75rem,1fr)/minmax(0,1fr) auto;padding:.375rem .5rem .375rem .625rem}
[class*=rtl] .t1b-card-tag{padding:.375rem .625rem .375rem .5rem}
.t1b-card-name{grid-column:1/-1;unicode-bidi:isolate;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-size:.875rem;font-weight:600;line-height:1.5;${DOTS}}
.t1b-card-name::after{content:"";position:absolute;inset:0;z-index:1}
.t1b-card-name:focus-visible{outline:none}
.t1b-card:has(.t1b-card-name:focus-visible) .t1b-card-box{outline:3px solid var(--bk-ink);outline-offset:3px}
.t1b-card-sizes{grid-area:2/1/auto/-1;min-height:1.625rem;unicode-bidi:normal;text-wrap:balance;font-size:.875rem;font-weight:600;line-height:1.625rem}
.t1b-card-sizes s{color:color-mix(in srgb,var(--bk-ink) 58%,var(--bk-surface-alt));font-weight:400;text-decoration-color:var(--bk-danger)}
.t1b-card-sizes>*{display:inline-block;margin-right:.4375rem}
[class*=rtl] .t1b-card-sizes>*{margin:0 0 0 .4375rem}
.t1b-card-sizes i{width:.875rem;height:.875rem;vertical-align:-.0625rem;box-shadow:inset 0 0 0 1px rgb(0 0 0/.2)}
.t1b-card-cost{grid-row:3;align-self:end;display:flex;flex-wrap:wrap;align-items:baseline;gap:0 .5rem;min-width:0}
.t1b-card-cost b{color:var(--bk-danger);font-size:.8125rem;font-weight:700;line-height:1.5}
.t1b-card .t1b-card-price{${priceIn("var(--room,50vw - 6rem)", "var(--price,1.25rem)", 0.56, 1.3)};font-weight:800;line-height:1.6}
.t1b-card .t1b-card-price small{margin:0;line-height:1}
.t1b-card-plus{position:relative;grid-row:3;align-self:end;width:2.5rem;height:2.5rem}
.t1b-card-plus::before{content:"";position:absolute;inset:-.125rem}
.t1b-more{width:100%;min-height:4.75rem!important;justify-content:space-between;padding-inline:1rem;${card("front", "var(--bk-primary)")};color:var(--bk-on-primary);font-size:1.5rem;font-weight:800}
.t1b-more .material-symbols-outlined{font-size:1.875rem}
.t1b-more:focus-visible{outline:3px solid currentColor;outline-offset:-6px}
.t1b-wall>div:has(>.t1b-more){margin-top:0}
.t1b-dept{margin-bottom:1rem;padding-inline:1rem}
.t1b-dept .t1b-lid{aspect-ratio:auto;height:1.75rem}
.t1b-dept .t1b-front{padding:.75rem .75rem .875rem}
.t1b-dept .t1b-tag{padding:.25rem .875rem .75rem}
.t1b-dept h1{--fit-max:6rem;font-weight:800;line-height:1.3}
@media (max-width:767px){
.t1b-shelves:has(>.t1b-card:last-child:nth-child(odd))::after{${PLANK};position:relative;inset:auto;align-self:end}
${SHELF}:has(>:only-child){grid-template-columns:minmax(0,1fr)}
}
@media (min-width:768px){
.t1b-wall{--plank:1rem}
.t1b-wall [data-catalog-grid]>:not(.t1b-shelves){padding-inline:2rem}
.t1b-head{padding:0 2rem 1.5rem}
.t1b-big{font-size:clamp(3.5rem,5.6vw,7rem)}
.t1b-shelves{grid-template-columns:repeat(4,minmax(0,1fr))}
.t1b-card{--price:1.125rem;--room:(25vw - 6.5rem);padding:2.5rem max(.75rem,4.5%) var(--plank)}
.t1b-card-box::before{inset-inline:-4%}
.t1b-more{min-height:7rem!important;padding-inline:2rem;font-size:2.5rem}
.t1b-more .material-symbols-outlined{font-size:2.75rem}
.t1b-dept{padding-inline:2rem;margin-bottom:1.75rem}
.t1b-dept .t1b-lid{height:3rem}
.t1b-dept .t1b-front{padding:1.25rem 1.5rem 1.5rem}
.t1b-dept .t1b-tag{display:flex;align-items:end;justify-content:space-between;gap:3rem;padding:.5rem 2rem 1rem}
.t1b-dept h1{--fit-max:min(9rem,14svh);flex:1;min-width:0}
.t1b-shelves:has(>.t1b-card:last-child:not(:nth-child(4n)))::after{${PLANK};position:relative;inset:auto;align-self:end;grid-column:4/-1}
.t1b-shelves:has(>.t1b-card:last-child:nth-child(4n+2))::after{grid-column:3/-1}
.t1b-shelves:has(>.t1b-card:last-child:nth-child(4n+1))::after{grid-column:2/-1}
${SHELF}:has(>:last-child:nth-child(-n+3)){grid-template-columns:repeat(auto-fit,minmax(18rem,1fr))}
${SHELF}:has(>:last-child:nth-child(-n+3))::after{content:none}
${SHELF}:has(>:last-child:nth-child(-n+3)) .t1b-card{padding-inline:max(.75rem,calc((100% - 26rem) / 2))}
${SHELF}:has(>:last-child:nth-child(6)){grid-template-columns:repeat(3,minmax(0,1fr))}
${SHELF}:has(>:last-child:nth-child(6))::after{content:none}
}
@media (min-width:1280px){
${SHELF}:has(>:last-child:nth-child(5)){grid-template-columns:repeat(5,minmax(0,1fr))}
${SHELF}:has(>:last-child:nth-child(5))::after{content:none}
}
@media (min-width:1024px){
.t1b-card .t1b-front{padding:.75rem .75rem .625rem}
.t1b-card-tag,[class*=rtl] .t1b-card-tag{--plus:clamp(2.5rem,2.2vw,3.5rem);grid-template-rows:auto auto minmax(calc(var(--plus) + .625rem),1fr);padding:.5rem .875rem .75rem}
.t1b-card-name{font-size:clamp(.9375rem,1.15vw,1.5rem)}
.t1b-card{--price:clamp(1.375rem,1.7vw,2.375rem);--room:(23vw - 6.75rem)}
.t1b-card-plus{width:var(--plus);height:var(--plus)}
.t1b-sub{font-size:clamp(1rem,1.1vw,1.625rem)}
${FIRST_ROW}
}
@media (min-width:1024px) and (hover:hover){
.t1b-card:hover .t1b-lid{transform:translateY(-16%) rotate(-1.4deg)}
.t1b-card:hover .t1b-card-piece{transform:translateY(-1.5%)}
.t1b-card-photo>.t1b-card-worn{display:block;overflow:hidden}
.t1b-card-worn>span{position:absolute;inset:0 6%;border:.375rem solid var(--bk-surface-alt);background:var(--bk-surface-alt);transform:translateY(103%);transition:transform .42s cubic-bezier(.2,.9,.3,1)}
.t1b-card:hover .t1b-card-worn>span{transform:none}
.t1b-card:hover .t1b-card-worn+.t1b-card-piece{opacity:0;transform:translateY(-8%);transition-duration:.18s}
.t1b-card .t1-swift{unicode-bidi:normal;position:relative;inset:auto;grid-column:1/-1;grid-row:2;display:block;padding-block:.375rem 0;background:none;text-wrap:balance;opacity:1;translate:none}
.t1b-card .t1-swift button{display:inline-grid;margin:0 0 .25rem;margin-inline-end:.25rem;vertical-align:top;min-width:clamp(2.25rem,1.9vw,3.25rem);height:clamp(2.25rem,1.9vw,3.25rem);padding-inline:.25rem;border:2px solid currentColor;font-family:var(--bk-font-display);font-size:clamp(1rem,.85vw,1.5rem)}
.t1b-card .t1-swift button:disabled{border-width:1px}
.t1b-card .t1-swift .material-symbols-outlined{font-size:1.25rem}
.t1b-card:has(.t1-swift) .t1b-card-sizes{${HEARD_ONLY}}
.t1b-more:hover{background-color:color-mix(in srgb,var(--bk-primary) 86%,black)}
}
`;

/** The departments: words as large as the room beside the photo allows. */
const DEPARTMENTS = `
.t1b-depts{position:relative;overflow:hidden;color:var(--bk-ink)}
.t1b-depts-words{padding:2.25rem 1rem 1.5rem}
.t1b-depts-title{font-size:1.5rem;font-weight:800;line-height:1.4}
.t1b-depts-words :is(h2,p)+ul{margin-top:.75rem}
.t1b-depts a{display:flex;align-items:center;gap:1rem}
.t1b-depts a>span:first-child{--fit-max:min(24vw,8rem);flex:1;min-width:0;font-weight:800;line-height:${lead(1.24)}}
.t1b-depts .material-symbols-outlined{flex:none;font-size:2.5rem;transition:transform .3s cubic-bezier(.3,1.6,.5,1)}
.t1b-depts a:focus-visible{outline:3px solid currentColor;outline-offset:2px}
.t1b-depts-photo{position:relative;aspect-ratio:10/9}
.t1b-depts-photo img{object-position:var(--focus,50%) 50%}
@media (min-width:1024px){
.t1b-depts{--h:clamp(32rem,54vw,min(calc(100svh - 4.5rem),72rem));display:grid;align-items:center;min-height:min(var(--h),60vw)}
.t1b-depts-words{padding:3rem 2rem}
.t1b-depts-title{font-size:1.875rem}
.t1b-depts a>span:first-child{--fit-max:calc(var(--h) * .8 / var(--n) / 1.24)}
.t1b-depts .material-symbols-outlined{font-size:3.5rem}
.t1b-depts:has(>.t1b-depts-photo){height:var(--h)}
.t1b-depts:not([data-side]):has(>.t1b-depts-photo){grid-template-columns:minmax(0,2fr) minmax(0,3fr)}
.t1b-depts-photo{height:100%;aspect-ratio:auto}
.t1b-depts[data-side] .t1b-depts-photo{position:absolute;inset:0;z-index:-1}
.t1b-depts[data-side]{isolation:isolate}
.t1b-depts[data-side] .t1b-depts-words{width:36vw}
.t1b-depts[data-side=right] .t1b-depts-words{margin:0 0 0 auto}
.t1b-depts[data-side=left] .t1b-depts-words{margin:0 auto 0 0}
.t1b-depts:not(:has(>.t1b-depts-photo)) ul{display:grid;grid-template-columns:repeat(auto-fit,minmax(24rem,1fr));gap:0 4rem}
}
@media (hover:hover){
.t1b-depts a{transition:opacity .25s}
.t1b-depts ul:hover a:not(:hover){opacity:.4}
.t1b-depts a:hover .material-symbols-outlined{transform:translateX(.5rem)}
[class*=rtl].t1b-depts a:hover .material-symbols-outlined{transform:translateX(-.5rem)}
}
`;

/** The product page: the piece stands on its own box, as large as the screen,
 *  and the label on the front is where it is chosen and bought. What the shop
 *  wrote about it is the label of the next box down. */
const P = "[data-piece-stage=boxes]";
const FIRST = `${P} .t1s-cell:first-child:is([data-cut],[data-bare],[data-print])`;
const LID = (rise: string) => `content:"";position:absolute;inset:0 ${rise} auto;height:var(--lid);${card("lid")};border-radius:3px 3px 4px 4px`;

const STAGE = `
${P}{--lid:2rem;--side:.625rem;--line:${lead(1.1)};--face:var(--bk-accent);padding-bottom:1.75rem;background:var(--bk-surface)}
${P} .t1s-photos,${P} .t1s-photos>dialog{${wall("m", "50% 70%")}}
${P} .t1s-photos::after{${LID("calc(var(--side) - 1.1%)")};top:auto;bottom:0}
${P} .t1s-track{position:relative;z-index:1}
${P} .t1s-cell{padding-bottom:var(--lid)}
${P} .t1s-cell:is([data-cut],[data-print]){container-type:size}
${P} .t1s-poster{--fit-max:calc(29cqh / var(--rows) / var(--line));color:var(--bk-ink);font-weight:800;text-align:center}
${P} [data-wide] .t1s-poster{--fit-max:calc((100cqh - 63cqw) / var(--rows) / var(--line))}
${P} .t1s-poster .fit{line-height:var(--line)}
@media (max-width:1023px){
${P} .t1s-poster-lines{display:block;padding:.625rem 1rem 0}
${P} .t1s-poster-stack{display:none}
${P} [data-bare] .t1s-poster{--fit-max:38vw;padding-inline:1rem}
${P} [data-bare] .t1s-poster-lines{display:none}
${P} [data-bare] .t1s-poster-stack{display:block}
}
${P} .t1s-photo{z-index:1}
${P} [data-cut]>.t1s-photo{margin:-4vw 0 -.625rem}
${P} [data-cut] img{object-position:50% 100%;mask-image:linear-gradient(to top,transparent,#000 2.6%)}
${P} [data-print]>.t1s-photo{align-self:center;width:auto;max-width:calc(100% - 2rem);aspect-ratio:1;margin-top:.75rem;border:.5rem solid var(--bk-surface-alt);border-bottom:0;box-shadow:0 1px 2px rgb(0 0 0/.3),0 0 22px -6px rgb(0 0 0/.55)}
${P} .t1s-marks{z-index:2;justify-content:center}
${P} .t1s-marks button{flex:0 1 3.25rem;padding:0 .1875rem .875rem}
${P} .t1s-marks i{background:color-mix(in srgb,var(--bk-ink-on-accent,var(--bk-ink)) 30%,transparent)}
${P} .t1s-marks [aria-current] i{background:var(--bk-ink-on-accent,var(--bk-ink))}
${P} .t1s-say{padding:.5rem .875rem 1rem}
${P} .t1s-price{font-family:var(--bk-font-display)}
${P} .t1s-saved,${P} .t1s-left{color:var(--bk-danger);font-weight:700}
${P} .t1s-colour{border:2px solid var(--bk-ink)}
${P} .t1s-bar .t1s-wa{background:var(--bk-accent);color:var(--bk-ink-on-accent)}
${P} .t1s-words{--face:var(--bk-primary);--lid:1.75rem;--in:.5rem;position:relative;isolation:isolate;margin-inline:var(--side);padding:calc(var(--lid) + 2rem) calc(var(--in) + .875rem) 2.25rem;border-radius:0 0 3px 3px;${board()}}
${P} .t1s-words::before{${LID("-1.1%")}}
${P} .t1s-words::after{content:"";position:absolute;inset:calc(var(--lid) + .875rem) var(--in) .625rem;z-index:-1;${PAPER}}
@media (max-width:1023px){
${P}.t1s{--peek:calc(8.5rem + var(--offer,0rem))}
${P}.t1s[data-asks]{--peek:calc(14rem + var(--offer,0rem))}
${P}:has(.t1s-top s){--offer:2.5rem}
${P} .t1s-top:not(:has(s)){${HEARD_ONLY}}
${P} .t1s-ask-name:not(:has(button)){min-height:2.25rem}
${P} .t1s-ask:first-child{margin-top:0}
${P} .t1s-track:not(:has([data-bare])){height:calc(clamp(80vw + var(--lid),calc(100svh - var(--t1-promo,0px) - var(--top) - var(--bar) - var(--peek)),133.4vw) + var(--over,0px))}
${P} .t1s-name{${HEARD_ONLY}}
${P}.t1s[data-poster] .t1s-price{flex:1;flex-direction:row;align-items:baseline;font-size:2rem;line-height:1.4}
${P} .t1s-panel{position:relative;margin-inline:var(--side);padding:.875rem .5rem .625rem;border-radius:0 0 3px 3px;--lid:0px;${board()}}
${P} .t1s-say{${PAPER}}
}
@media (min-width:1024px){
${P}{--panel:clamp(23rem,31vw,38rem);--floor:1.5rem;--face:var(--bk-primary);--box:clamp(8.5rem,24svh,20rem);--line:${lead(1.06)};isolation:isolate;padding-bottom:0}
${P}::before{content:"";position:absolute;inset:0 0 auto;z-index:-1;height:calc(var(--h) + var(--over,0px));${wall("d", "50% 100%")}}
${P} .t1s-photos>dialog{${wall("d", "50% 100%")}}
${P} .t1s-photos::after{content:none}
${P} .t1s-cell{padding-bottom:0}
${FIRST}{--face:var(--bk-accent);--lid:clamp(2.25rem,5svh,4.5rem);padding-bottom:var(--floor)}
${FIRST} .t1s-poster{--under:0;--fit-max:calc((var(--box) - 3.75rem) / (var(--stack) * var(--line) + var(--under)));position:relative;inset:auto;order:2;align-self:center;align-content:stretch;width:min(76%,150svh);height:calc(var(--box) + var(--lid));padding:calc(var(--lid) + 1.25rem) 1.25rem 1.125rem;border-radius:0 0 3px 3px;${board()}}
${FIRST} .t1s-poster[data-hangs]{--under:.26}
${FIRST} .t1s-poster::before{${LID("-1.1%")}}
${FIRST} .t1s-poster-stack{align-content:center;padding:0 1.5rem calc(var(--fit-max) * var(--under));${PAPER}}
${FIRST}>.t1s-photo{align-self:center;margin-top:.5rem}
${FIRST}[data-cut]>.t1s-photo{width:72%;margin-bottom:calc(min(72cqw * var(--tall,1),100cqh - var(--box) - var(--lid)) * -.04)}
${FIRST}[data-wide]{--tall:.622}
${FIRST}[data-bare] .t1s-poster{--box:clamp(14rem,44svh,34rem);margin-top:auto}
${P} .t1s-photos[data-odd]:not(:has(+.t1s-words)) .t1s-cell:not(:first-child):last-child{grid-column:1/-1;justify-self:center;width:50%!important;border:.625rem solid var(--bk-surface-alt);box-shadow:0 1px 2px rgb(0 0 0/.3),0 1.5rem 2.5rem -1.5rem rgb(0 0 0/.55);margin-block:1.5rem 2.5rem}
${P} .t1s-panel-in{height:calc(100svh - var(--top) - var(--t1-promo,0px) - var(--floor));max-height:calc(var(--h) - var(--floor));isolation:isolate;margin-inline:1.25rem;padding:calc(var(--lid) + 1rem) .875rem .875rem;border-radius:0 0 3px 3px;${board()}}
${P} .t1s-panel-in::before{${LID("-1.4%")}}
${P} .t1s-panel-in::after{content:"";position:absolute;inset:calc(var(--lid) + 1rem) .875rem .875rem;z-index:-1;${PAPER}}
${P} .t1s-say{padding:clamp(.75rem,2.4svh,1.5rem) 1.25rem 1rem}
${P} .t1s-name{${HEARD_ONLY}}
${P} .t1s-price{margin-top:0;font-size:${snug("clamp(1.75rem,3vw,4rem)", "1.5rem")};line-height:1.4}
${P} .t1s-asks{margin-top:0}
${P} .t1s-notes{order:1;display:flex;flex-direction:column;justify-content:flex-end}
${P} .t1s-say:has(.t1s-ask~.t1s-ask)>.t1s-line{order:1}
${P} .t1s-bar{padding:0 1.25rem 1.25rem}
${P} .t1s-colour{min-height:clamp(3.25rem,9svh,6rem)}
${P} .t1s-bar .t1-go{--say:clamp(1.125rem,1.5vw,1.625rem);justify-content:center;padding-inline:1rem}
${P} .t1s-bar .t1-go>bdi,${P} .t1s-bar:has(.t1s-in) .t1s-wa{display:none}
${P} .t1s-bar:has(.t1s-in) .t1-go{justify-content:space-between;white-space:nowrap}
}
@media (min-width:1024px) and (max-height:47rem){
${P}{--floor:1rem}
${P} .t1s-panel-in{--lid:1.75rem;padding-top:calc(var(--lid) + .75rem)}
${P} .t1s-panel-in::after{top:calc(var(--lid) + .75rem)}
${P} .t1s-say{gap:.375rem;padding-block:.625rem .5rem}
${P} .t1s-price{font-size:${snug("clamp(1.75rem,2.6vw,2.5rem)", "1.5rem")};line-height:1.35}
${P} .t1s-line{order:1}
${P} .t1s-bar{padding:0 .875rem .875rem}
${P} .t1s-bar .t1-go{min-height:4rem}
}
@media (prefers-reduced-motion:no-preference){
${P} .t1s-photos:not([data-led]) .t1s-cell:first-child:is([data-cut],[data-print]) .t1s-photo{transform-origin:50% 100%;animation:t1b-land .72s backwards}
}
@keyframes t1b-land{0%{transform:translateY(-16%) rotate(-2.5deg);animation-timing-function:cubic-bezier(.5,0,.9,.6)}46%{transform:none;animation-timing-function:ease-out}60%{transform:scale(1.018,.972);animation-timing-function:ease-in-out}78%{transform:translateY(-1.2%) scale(.996,1.006);animation-timing-function:ease-in}to{transform:none}}
@media (min-width:1024px) and (min-height:47.01rem){
${P} .t1s-ask:only-of-type .t1-opts:not([data-wide]){grid-template-columns:repeat(var(--in-row,3),minmax(0,1fr))!important}
${P} .t1-opts:has(>:nth-child(2):last-child){--in-row:2}
${P} .t1-opts:has(>:is(:nth-child(4),:nth-child(7),:nth-child(8)):last-child){--in-row:4}
${P} .t1-opts:has(>:is(:nth-child(5):last-child,:nth-child(10))){--in-row:5}
${P} .t1s-ask:only-of-type{container-type:inline-size}
${P} .t1s-ask:only-of-type .t1-opts:not([data-wide],:has(>:nth-child(13))) .t1-opt{min-height:clamp(4rem,9svh,6rem);font-size:min(clamp(1.5rem,2vw,2.25rem),(100cqi/var(--in-row,3) - 1rem)/(var(--chars,2)*.68))}
}
`;

/** The shop around the boxes. The page ends on the front of a very big one,
 *  with the shop's name on its label and the links beside it, printed in cells
 *  as a shoe box prints its sizes. */
const CHROME = `
.t1-head,.t1-foot{--head-weight:800;${FRAME}}
.t1-head{--count:var(--bk-danger);--menu:var(--bk-surface);--on-menu:var(--bk-ink)}
.t1-foot{--on-foot:var(--bk-on-primary);--foot-go:var(--bk-accent);--on-foot-go:var(--bk-words-on-accent,var(--bk-on-accent));--lid:1.75rem}
${shopCss(OPEN)}
${OPEN} .t1b-stack{--top:0px;--lay:3.5rem}
@supports (animation-timeline:scroll()){
${ROOMS},${OPEN} :is([data-dressed=thanks],[data-dressed=track]){--sky:transparent}
${ROOMS} .t1-head::before{animation:t1-solid linear both;animation-timeline:scroll(root);animation-range:0 5rem}
}
${MENU_CSS}
.t1-foot{${board("var(--bk-primary)")}}
.t1-foot::before{content:"";display:block;position:relative;height:var(--lid);margin:0 -.25rem calc(var(--lid) * -1);${card("lid", "var(--bk-primary)")};box-shadow:0 .375rem .625rem rgb(0 0 0/.3)}
.t1-foot-main{padding:3rem .875rem 1.5rem}
.t1-foot-id{padding:.25rem 1rem .5rem;${PAPER}}
.t1-foot-word{--fit-max:34vw}
.t1-foot-reach{padding-block:.5rem .25rem}
.t1-foot-cols{columns:auto;display:flex;flex-wrap:wrap;gap:.375rem;margin:0;padding:1rem 0 0}
.t1-foot-cols :is(nav,ul){display:contents}
.t1-foot-cols h2{${HEARD_ONLY}}
.t1-foot-cols li{flex:1 1 auto;display:flex}
.t1-foot-cols a{flex:1;justify-content:center;min-height:3rem;padding:.25rem .75rem;border:2px solid color-mix(in srgb,var(--on-foot) 62%,transparent);font-family:var(--bk-font-display);font-size:1.0625rem;font-weight:600;line-height:1.5;text-align:center}
.t1-foot-cols a:hover{background:var(--on-foot);color:var(--bk-primary);text-decoration:none}
@media (min-width:1024px){
${OPEN} .t1b-stack{--lay:4.5rem}
.t1-foot{--lid:3rem}
.t1-foot-main{align-items:stretch;padding:5.25rem 2rem 2.5rem}
.t1-foot-id{padding:.75rem 2.25rem 1.5rem}
.t1-foot-word{--fit-max:min(20vw,40svh)}
.t1-foot-reach>a{font-size:min(1.5em,1.9vw)}
.t1-foot-cols{align-content:stretch;gap:clamp(.5rem,.7vw,1rem);padding:0}
.t1-foot-cols li{flex-basis:30%}
.t1-foot-cols a{min-height:4.25rem;padding-inline:1rem;border-width:max(2px,.18vw);font-size:clamp(1.25rem,1.9vw,3rem)}
}
`;

/** The shared sections in the look's clothes: product, cart, checkout,
 *  search, thank-you, tracking and the policy pages. */
const SHARED = `
${ROOT} [data-section-type=announcement_bar]>div{border:0!important;background:var(--bk-surface-alt)!important;color:var(--bk-ink)!important}
`;

const sheet = (...parts: string[]) => parts.join("").replace(/\n/g, "");
const PIECES_CSS = sheet(FIT_CSS, PROMO_CSS, BOXES, STACK, WALL, DEPARTMENTS, STAGE);
const SHOP_CSS = sheet(titleFace(1.15), CHROME, SHARED, BOXES_PAGES);

export function BoxesStyle() {
  return (
    <style href="bk-t1_boxes" precedence="bk-sections">
      {PIECES_CSS}
    </style>
  );
}

export function BoxesShopStyle() {
  return (
    <>
      <BoxesStyle />
      <style href="bk-t1_boxes-shop" precedence="bk-sections">
        {SHOP_CSS}
      </style>
    </>
  );
}
