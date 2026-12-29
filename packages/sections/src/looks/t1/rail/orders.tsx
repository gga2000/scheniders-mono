// The abaya look's cart, checkout, thank-you page and tracker. What was picked
// hangs on a rail, on the same wall as in the shop. Whatever is written stands
// on white paper: the sums on a swing tag, and what the shopper fills in and
// the shop answers on a sheet held to the rail by two brass clips.

import { BAND, ORDERS_CSS } from "../orders.css";
import { cardParcel } from "../parcel.css";
import { BEAM, brass, cast, CORNER, CUT_OUT, ON_PAPER, PAPER, rod, SHADE, shade, TILE } from "./brass";
import { wideOnPhone } from "./shelf.css";
import { RailStyle } from "./skin";

const ROOT = "[data-store-root]";
const DARK = `${ROOT}[data-bk-scheme=dark]`;
const CUT = `img${CUT_OUT}`;
/** A photo a shop took itself: a print on the clips of a hanger. */
const OWN = `img:not(${CUT_OUT})`;
const parts = (names: string[]) => `:is(${names.map((p) => `[data-dressed=${p}]`).join()})`;
const on = (...names: string[]) => `${ROOT} ${parts(names)}`;

const LINES = on("cart", "order");
const PHOTO = `${LINES} li>div:first-child>div:nth-last-child(3)`;
const WORDS = `${LINES} li>div:first-child>div:nth-last-child(2)`;
const SUMS = `${on("sum")}>[data-receipt-soft]`;
const IN_ROOM = on("thanks", "track");
const STAGE = `${IN_ROOM}>div>[data-order-stage]`;
const HANGING = `${STAGE}>[data-thanks-pieces]:nth-child(n)`;
const PARCEL = `${STAGE}>[data-order-parcel]`;
/** What the parcel stands on: a plaster shelf with the rail under it, or a
 *  computer's floor. */
const SHELF = `${STAGE}:has(>[data-order-parcel])::after`;
const TRACK_IN = `${on("track")}>div`;
/** The tracker before it has an order to show. */
const ASKING = `${TRACK_IN}:has(>form)`;
const ORDERS = `${TRACK_IN}>[data-track-orders]`;
const FEW = `${on("empty")} [data-empty-pieces]`;

/** `--rail` is how far under a part's edge its rail hangs, `--g` how long a
 *  clip is that fits it, `--leaf` where the paper under it begins. */
const BASE = `
${ROOT}{${SHADE};--o-top:3.5rem;--o-bar:4.25rem;--o-panel-w:clamp(22.5rem,31vw,42rem);--o-panel:transparent;--o-title:var(--bk-ink);--o-tile-a:transparent;--o-tile-b:transparent;--o-field:var(--bk-surface-alt);--o-side:color-mix(in srgb,var(--bk-primary) 86%,var(--bk-on-primary));--o-on-side:var(--bk-on-primary);--tint:50%;--now:var(--bk-primary);--on-now:var(--bk-on-primary);--tape:var(--bk-primary)}
${DARK}{--tint:12%;--now:var(--bk-surface);--on-now:var(--bk-ink);--tape:var(--bk-surface)}
${ROOT}{--o-leaf:color-mix(in srgb,var(--bk-ink) 6%,color-mix(in srgb,var(--bk-surface) var(--tint),${PAPER}))}
${ROOT} [data-dressed]{--t1-go:var(--bk-primary);--t1-on-go:var(--bk-on-primary);--t1-r:0;--line:1.14;--rail:.75rem;--fall:1.25rem;--rod:.5rem;--g:calc(var(--rod)*6.9);--leaf:calc(var(--rail) + var(--rod)*1.125);--under:calc(var(--rail) + var(--rod) + var(--fall))}
`;

/** What was picked, hung on the rail of its row. A garment's photo is
 *  measured in \`--w\`, the width of the whole picture; a print in \`--pw\`, the
 *  width of the hanger that holds it. */
const hang = (cell: string) => `
${cell}>img,${cell}::before{--sx:calc(var(--w)*.075);--sy:calc(var(--w)*.085)}
${cell} ${CUT}{inset:calc(var(--rail) - var(--w)*.019) auto auto 50%!important;width:var(--w)!important;height:calc(var(--w)*1.4)!important;max-width:none;translate:-50% 0;object-fit:cover;filter:${cast("1.5px")}}
${cell} ${OWN}{inset:calc(var(--rail) + var(--pw)*.137) auto auto 50%!important;width:calc(var(--pw)*.94)!important;height:calc(var(--pw)*1.2533)!important;max-width:none;translate:-50% 0;object-fit:cover;background:${PAPER};box-shadow:calc(var(--pw)*.075) calc(var(--pw)*.085) 2px ${shade(40)}}
${cell}:has(${OWN})::before{content:"";position:absolute;z-index:1;top:calc(var(--rail) - var(--pw)*.019);left:50%;width:var(--pw);aspect-ratio:1000/176;translate:-50% 0;background:url(/looks/t1/rail-clip.webp) 0 0/100% 100%;filter:drop-shadow(calc(var(--pw)*.075) calc(var(--pw)*.085) 1.5px ${shade(42)})}
`;
/** The words beside a piece begin under the rail's shadow. */
const BESIDE = `${WORDS}{padding-top:calc(var(--under) + .5rem)}`;
const PLACES = `
${on("cart")}{position:relative;isolation:isolate}
${LINES} li:nth-child(n){position:relative;background:${rod("var(--rail)")}}
${PHOTO}{container-type:size}
${PHOTO}>img,${PHOTO}::before{--w:min(calc((100cqh - var(--rail) - .5rem)/1.42),122cqw);--pw:min(calc((100cqh - var(--rail) - .5rem)/1.41),94cqw)}
${hang(PHOTO)}
`;

/** Words on paper keep one ink in every shop, big titles too. */
const TO_PAPER = `${ON_PAPER};--o-field:var(--o-leaf);--o-title:var(--bk-ink)`;

/** The sums: a swing tag on a string. */
const TAG = `
${on("sum")}{position:relative;padding-top:calc(var(--rail) + var(--rod) + 1.625rem)}
${SUMS}{position:relative;isolation:isolate;margin:0 var(--pad) 1.75rem;padding:2.125rem 1.25rem 1rem;filter:drop-shadow(.625rem .75rem 1px ${shade(38)});${TO_PAPER}}
${SUMS}::before{content:"";position:absolute;inset:0;z-index:-1;background:radial-gradient(circle at 50% 1.125rem,transparent .25rem,#b9bca4 .28125rem .375rem,${PAPER} .40625rem);clip-path:polygon(1.75rem 0,calc(100% - 1.75rem) 0,100% 1.75rem,100% 100%,0 100%,0 1.75rem)}
${SUMS}::after{content:"";position:absolute;bottom:calc(100% - 1.25rem);left:50%;width:.4375rem;height:calc(1.625rem + var(--rod) + 1.375rem);margin-left:-.21875rem;border:1.5px solid #3b4022;border-radius:.25rem}
`;

/** The sheet the shopper writes on and the shop answers on, the rail it hangs
 *  from, and the shadows of both on the wall. */
const flat = (colour: string) => `linear-gradient(${colour},${colour})`;
const LEAF = "calc(100% - var(--edge)*2) calc(100% - var(--leaf) - 1rem) no-repeat";
const SHEET = `background:${flat(PAPER)} var(--edge) var(--leaf)/${LEAF},${brass()} 0 var(--rail)/100% var(--rod) no-repeat,${flat(shade(40))} calc(var(--edge) + .75rem) calc(var(--leaf) + .875rem)/${LEAF},${flat(shade(36))} 0 calc(var(--rail) + var(--fall))/100% var(--rod) no-repeat`;
const GRIP = "url(/looks/t1/rail-grip.webp)";
const CLIPS = `top:calc(var(--rail) + var(--rod)*.5 - var(--g)*.44);inset-inline:calc(var(--edge) + 1.25rem);height:var(--g);background:${GRIP} 0 0/auto 100% no-repeat,${GRIP} 100% 0/auto 100% no-repeat;filter:drop-shadow(1.5px 2px 1px rgb(20 24 8/.45));pointer-events:none`;
const WRITTEN = `
${on("form", "thanks", "track")}{--edge:.75rem;--pad:calc(var(--edge) + 1rem);--out:1rem}
${on("form")}{position:relative;isolation:isolate;padding-top:calc(var(--rail) + 2.75rem);${TO_PAPER}}
${on("form")}::before{content:"";position:absolute;z-index:-1;inset:0 0 var(--bar);${SHEET}}
${on("form")}::after{content:"";position:absolute;z-index:1;${CLIPS}}
${IN_ROOM}>div{position:relative;isolation:isolate}
${IN_ROOM}>div>:not([data-order-stage]){${TO_PAPER}}
${IN_ROOM}>div::before{content:"";position:absolute;grid-area:2/1/-1/-1;z-index:-2;inset:0 0 var(--bar);${SHEET}}
${IN_ROOM}>div::after{content:"";position:absolute;grid-area:2/1/-1/-1;z-index:-1;${CLIPS}}
${STAGE}{z-index:-3}
${on("thanks")} [data-thanks-said]>p:first-child{font-size:2rem;line-height:1.3}
${on("track")} :is([data-track-says]>p:first-child,form>p){font-family:var(--bk-font-display);font-size:1.625rem;font-weight:900;line-height:1.35}
${TRACK_IN}>[data-track-steps]>[aria-current],${ORDERS}>[aria-pressed=true]{background:var(--now);color:var(--on-now)}
${ORDERS}{gap:.25rem;margin-inline:var(--edge);background:none}
${ORDERS}>[aria-pressed=false]{background:var(--o-field)}
`;

/** The thanks: the pieces are hung up one after the other, and swing. */
const ANSWERS = `
${HANGING}{display:flex;align-items:stretch;justify-content:center;background:${rod("var(--rail)")}}
${HANGING}>span:nth-child(n){width:calc(100cqw/var(--n));height:100cqh;overflow:visible}
${HANGING}>span>img,${HANGING}>span::before{--w:min(calc((100cqh - var(--rail) - .5rem)/1.42),calc(160cqw/var(--n)));--pw:min(calc((100cqh - var(--rail) - .5rem)/1.41),calc(94cqw/var(--n)))}
${hang(`${HANGING}>span`)}
@media (prefers-reduced-motion:no-preference){
${HANGING}>span{transform-origin:50% var(--rail);animation:t1r-hang 1.5s cubic-bezier(.35,0,.3,1) backwards}
${[1, 2, 3, 4].map((n) => `${HANGING}>:nth-child(${n}){animation-delay:${150 + n * 140}ms}`).join("")}
}
@keyframes t1r-hang{0%{opacity:0;transform:translateY(-1.25rem) rotate(0)}16%{opacity:1;transform:rotate(5deg)}36%{transform:rotate(-3.5deg)}56%{transform:rotate(2deg)}76%{transform:rotate(-1deg)}to{transform:rotate(0)}}
`;

/** The parcel is the sheet's own paper, taped in the shop's colour. A dark
 *  shop's main colour is a pale one: there the tape is as dark as the wall. */
const BOX = cardParcel(PARCEL, {
  light: PAPER,
  dark: "#3b4022",
  tape: "linear-gradient(100deg,color-mix(in srgb,var(--tape) 78%,#fff),var(--tape) 46%)",
  flat: "var(--tape)",
  deep: "#000",
});

const PHONE = `
@media (max-width:1023px){
${on("order")}{background:${rod("var(--rail)")}}
${on("order")} li:nth-child(n){max-width:5.25rem;background:none}
${on("order")} li:nth-child(-n+5):has(img){display:flex}
${on("order")} li>div:first-child>div:nth-last-child(3):nth-child(n){min-height:9.25rem;background:none}
${on("order")}>div>div.divide-dashed>div{align-self:flex-start;padding-block:calc(var(--under) + .5rem) .75rem}
${on("sum")}{background:${rod("var(--rail)")}}
${IN_ROOM}{--free:clamp(19rem,100svh - var(--t1-promo,0px) - var(--o-top) - var(--bar) - 15.25rem,42rem)}
${on("track")}:has(form){--free:clamp(14rem,100svh - var(--t1-promo,0px) - var(--o-top) - var(--bar) - 18rem - var(--more,0px),38rem)}
${STAGE}:has(>[data-thanks-pieces])>h1{padding-bottom:calc(var(--free)*.035)}
${STAGE}>h1 .fit.fit{--fit-max:calc(var(--free)*.36/var(--stack))}
${STAGE}+*,${on("track")} form>p{padding-top:calc(var(--rail) + 2.5rem)}
${STAGE}+[data-track-orders]{margin-top:calc(var(--rail) + 3rem)}
${on("track")} form>label+:is(label,button){margin-bottom:2.5rem}
}
@media (max-width:1023px){
${SHELF}{border-bottom:.5rem solid color-mix(in srgb,var(--bk-surface) 88%,#000)}
${IN_ROOM}>div:has(>[data-order-stage]>[data-order-parcel])::before{background-color:transparent;box-shadow:inset 0 calc(var(--rail) + .625rem) 0 ${shade(26)}}
}
@media (max-width:639px){
${BAND("min(41%,100% - 12.5rem)")}
${PHOTO}{aspect-ratio:1/1.45}
${BESIDE}
${on("cart")} li:only-child>div:first-child>div:nth-last-child(2){padding-top:.875rem}
}
`;

const TABLET = `
@media (min-width:640px) and (max-width:1023px){
${on("cart")} li:first-child:nth-last-child(odd)>div:first-child>div:nth-last-child(2){padding-top:calc(var(--under) + .5rem)}
${SUMS}{max-width:28rem;margin-inline:auto}
${on("form", "thanks", "track")}{--edge:max(.75rem,calc(50vw - 20rem))}
}
`;

/** The cart and the order form begin right under the bar, which shows its own
 *  brass edge only once the page moves. */
const UNDER_BAR = `
@supports (animation-timeline:scroll()){
${ROOT}:has(>main>div>.schn-section>:is([data-dressed=cart],[data-dressed=form],[data-dressed=empty])) .t1-head::before{animation:t1-solid linear both;animation-timeline:scroll(root);animation-range:0 2.5rem}
}
`;

/** The first tiles of the rows: there a rail ends in its brass ball. On the
 *  order form the first row's rail runs on to the sheet. */
const ends = (...tiles: string[]) => `${tiles.map((x) => `${x}::after`).join()}{content:""}`;
const THREES = `${LINES} ul:has(>:nth-child(5))>li`;

/** A computer: one rail runs across the whole screen. The sheet is clipped to
 *  it on the side one reads from, and the pieces hang beside it. */
const COMPUTER = `
@media (min-width:1024px){
${ROOT}{--o-top:4.5rem;--o-bar:5.25rem;--o-under:24rem}
${ROOT} [data-dressed]{--rail:2rem;--fall:1.75rem;--rod:.625rem}
${ROOT} [data-dressed]:is(:lang(ar),:lang(ckb),:lang(ku)){--turn:none;--from:right}
${LINES} li::after{position:absolute;top:calc(var(--rail) - var(--rod)*.35);inset-inline-start:calc(var(--rod)*-1.5);width:calc(var(--rod)*1.71);height:calc(var(--rod)*1.7);background:url(/looks/t1/rail-end.webp) 0 0/100% 100%;scale:var(--turn,-1 1)}
${ends(`${on("cart")} li:first-child`)}
@container t1-tile (min-aspect-ratio:1.15) and (min-width:26rem){${BESIDE}}
@container t1-tile (min-width:41rem){${BESIDE}}
${LINES} li>div:first-child:not(:has(img))>div:nth-last-child(2):nth-child(n){padding-top:calc(var(--under) + .5rem)}
${on("sum")}{padding-top:2.75rem}
${on("sum")}::before{content:"";position:absolute;top:.625rem;left:50%;width:.875rem;height:.875rem;margin-left:-.4375rem;border-radius:50%;background:radial-gradient(circle at 36% 30%,#fffdf0 8%,#d9c08f 26%,#a67b3d 56%,#54451f 92%);box-shadow:.375rem .4375rem 1px ${shade(42)}}
${SUMS}{margin:0 var(--pad) 1.25rem;padding:2.125rem 1.5rem 1.125rem}
${on("order")}>div>div.divide-dashed>div:nth-child(2){isolation:isolate}
${on("order")}>div>div.divide-dashed>div:nth-child(2)::before{content:"";position:absolute;inset:-2rem 0 0;z-index:-1;background:${TILE} 0 0/56rem var(--bk-surface);background-blend-mode:hard-light;-webkit-mask-image:linear-gradient(transparent,#000 2rem);mask-image:linear-gradient(transparent,#000 2rem)}
${on("form", "thanks", "track")}{--edge:clamp(1rem,1.5vw,1.75rem);--out:clamp(1rem,1.3vw,1.625rem);--pad:calc(var(--edge) + var(--out))}
${on("form")}{padding-top:0}
${on("form")}::before{content:none}
${on("form")}>div{position:relative;padding-top:calc(var(--rail) + 3rem)}
${on("form")}>div::before{content:"";position:absolute;grid-area:1/1/-3/-1;z-index:-1;inset:calc((var(--rail) + 3rem)*-1) calc(var(--pad)*-1) -2.25rem;${SHEET}}
${on("cart")} ul{grid-auto-rows:minmax(19rem,1fr)}
${on("order")} ul{grid-auto-rows:minmax(14rem,1fr)}
${STAGE}>h1{padding:calc(var(--free)*.035) clamp(.75rem,1.4vw,1.5rem)}
${STAGE}:has(>[data-thanks-pieces])>h1{order:2}
${STAGE}:has(>[data-order-parcel])>h1{padding-inline-start:clamp(1.5rem,2.4vw,2.75rem)}
${IN_ROOM}{overflow-x:clip}
${STAGE}{overflow:visible}
${STAGE}:has(>[data-order-parcel]){background:url(/looks/t1/rail-end.webp) var(--from,left) calc(var(--rod)*-.2) top calc(var(--over) + var(--rail) - var(--rod)*.35)/calc(var(--rod)*1.71) calc(var(--rod)*1.7) no-repeat}
${STAGE}>h1 .fit.fit{--fit-max:calc(var(--free)*.3/var(--stack))}
${HANGING}{--least:52%}
${IN_ROOM}>div::before{grid-area:1/1/-3/3;inset-block:var(--over) -2.25rem}
${IN_ROOM}>div::after{grid-area:1/1/-1/3;margin-top:var(--over)}
${STAGE}+*,${on("track")} form>p{padding-top:calc(var(--over) + var(--rail) + 3rem)}
${STAGE}+:is([data-track-orders],a[data-self-confirm=done]){margin-top:calc(var(--over) + var(--rail) + 3.5rem);padding-top:0}
${on("thanks")} [data-thanks-said]>p:first-child{font-size:clamp(1.75rem,min(3vw,5vh),3.5rem)}
${on("track")} :is([data-track-says]>p:first-child,form>p){font-size:clamp(1.5rem,min(2.1vw,3.6vh),2.5rem)}
${ASKING}{grid-template-rows:repeat(25,auto) minmax(0,1fr)}
${ASKING}::before{grid-area:1/1/-2/3;inset-block-end:0}
${on("track")} form>p+*{align-self:auto}
${on("track")} form>label+:is(label,button){margin-bottom:2.25rem}
}
@media (min-width:1024px) and (max-width:1279px){${ends(`${LINES} li:nth-child(n+2):nth-last-child(even)`)}}
@media (min-width:1280px){
${on("cart", "order")} ul:has(>:nth-child(4):last-child){grid-template-columns:repeat(4,minmax(0,1fr))}
${on("cart", "order")} ul:has(>:nth-child(5)){grid-template-columns:repeat(6,minmax(0,1fr))}
${on("cart", "order")} ul:has(>:nth-child(5))>:nth-child(n){grid-column:span 2}
${on("cart", "order")} ul:has(>:nth-child(5))>:is(:first-child:nth-last-child(3n+2),:first-child:nth-last-child(3n+2)+*,:first-child:nth-last-child(3n+1),:first-child:nth-last-child(3n+1)~:nth-child(-n+4)){grid-column:span 3}
${LINES} ul:has(>:nth-child(5):last-child){grid-template-rows:minmax(17rem,4fr) minmax(19rem,5fr)}
${ends(`${THREES}:nth-child(n+3):nth-last-child(3n)`, `${THREES}:nth-child(3):nth-last-child(3n+2)`)}
}
`;

/** Beside an empty cart: the shop's own cards, on the shelves' rail. On a
 *  computer they stand in one row and are as tall as the screen allows. */
const LONE = `${FEW}>:only-child`;
const EMPTY = `
${FEW}{--t1-plus:var(--bk-primary);--t1-on-plus:var(--bk-on-primary);row-gap:2rem;padding-bottom:1.5rem}
@media (max-width:1023px){${wideOnPhone(`${FEW}>:last-child:nth-child(odd)`)}}
@media (min-width:1024px){
${FEW}:nth-child(n){--col:calc((100vw - var(--o-panel-w))/var(--n));--foot:11.5rem;grid-template-columns:repeat(var(--n),minmax(0,1fr));grid-auto-rows:auto;align-content:start;padding:calc(var(--rail) - .75rem) 0 0}
${[1, 2, 3, 4].map((n) => `${FEW}[data-empty-pieces="${n}"]{--n:${n}}`).join("")}
@media (max-width:1279px){${FEW}[data-empty-pieces="4"]{--n:3}${FEW}>:nth-child(4){display:none}}
${FEW}>:nth-child(n){--room:(var(--col) - 6.75rem)}
${FEW} .t1r-bay:nth-child(n){--w:min(calc(var(--col)*1.05),calc((var(--h) - var(--foot))/1.42));--pw:min(calc(var(--col)*.97),calc((var(--h) - var(--foot))/1.52));aspect-ratio:auto;height:calc(var(--pw)*1.52)}
${FEW} .t1r-bay{--rh:var(--rod)}
${FEW}>:first-child .t1r-bay{overflow:visible}
${FEW}>:first-child .t1r-rod::before{inset:0 var(--sx) 0 calc(var(--sx)*-1)}
${FEW}>:first-child .t1r-rod::after{content:"";position:absolute;top:calc(var(--rh)*-.35);inset-inline-start:calc(var(--rh)*-1.5);width:calc(var(--rh)*1.71);height:calc(var(--rh)*1.7);background:url(/looks/t1/rail-end.webp) 0 0/100% 100%;scale:var(--turn,-1 1)}
${FEW} .t1r-bay[data-cut]{height:calc(var(--w)*1.42 + .75rem)}
${LONE}{--foot:3rem;display:grid;grid-template:minmax(0,1fr)/38% minmax(0,1fr)}
${LONE} .t1r-bay{--at:66%;grid-area:1/1/2/3}
${LONE} .t1r-card-words{grid-area:1/1;z-index:1;display:grid;grid-template:none/minmax(0,1fr);align-content:end;align-self:end;padding-bottom:1.5rem}
${LONE} .t1r-card-name{-webkit-line-clamp:4;font-size:clamp(1.75rem,3vw,3.75rem);font-weight:900;line-height:1.22}
${LONE} .t1r-card-plus{grid-row:4;margin-top:.5rem}
}
`;

/** In a dark shop the sun falls on the wall behind what hangs. */
const LIGHT = `
${SHELF}{content:"";position:absolute;inset:auto 0 0;z-index:-1;height:calc(var(--free)*.3);background:${flat("color-mix(in srgb,var(--bk-surface) 76%,#fff)")}}
${STAGE}::before{content:"";position:absolute;inset:0;z-index:-1;background:${CORNER("38vw")}}
${DARK} ${parts(["thanks", "track"])}>div>[data-order-stage]::before{${BEAM("38vw")}}
${DARK} [data-dressed=order],${DARK} [data-empty-pieces]{position:relative;isolation:isolate}
${DARK} [data-dressed=empty] h1{position:relative;z-index:1}
${DARK} :is([data-dressed=cart],[data-dressed=order],[data-empty-pieces])::before{content:"";position:absolute;inset:0;z-index:-1;${BEAM("-9rem", "10rem")}}
${DARK} [data-empty-pieces]:nth-child(n)::before{top:-9rem}
${DARK} [data-dressed=order]:nth-child(n)::before{${BEAM("-9rem", "2rem")}}
@media (min-width:1024px){
${STAGE}::before,${SHELF}{inset-inline-start:calc(var(--o-panel-w)*-1)}
${STAGE}::before{background:${CORNER("17vw")}}
${DARK} [data-empty-pieces]:nth-child(n)::before,${DARK} [data-dressed=order]:nth-child(n)::before{inset-inline-start:calc(var(--o-panel-w)*-1);${BEAM("-9rem", "10rem")}}
${DARK} [data-empty-pieces]:nth-child(n)::before{top:0}
${DARK} [data-dressed=form]{z-index:1}
${DARK} ${parts(["thanks", "track"])}>div>[data-order-stage]::before{${BEAM("17vw")}}
}
`;

const CSS = `${ORDERS_CSS}${BASE}${PLACES}${TAG}${WRITTEN}${ANSWERS}${BOX}${UNDER_BAR}${PHONE}${TABLET}${COMPUTER}${EMPTY}${LIGHT}`.replace(/\n/g, "");

export function RailOrders({ cards }: { cards?: boolean }) {
  return (
    <>
      {cards && <RailStyle />}
      <style href="bk-t1_rail-orders" precedence="bk-sections">
        {CSS}
      </style>
    </>
  );
}
