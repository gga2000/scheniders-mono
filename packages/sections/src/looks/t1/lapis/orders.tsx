// The Lapis look's cart, checkout, thank-you page and tracker. What was
// picked lies in sunk places of the same velvet as on the shelves. Whatever
// the shopper writes, and whatever the shop answers, is on one sheet of paper
// that lies on it, the jeweller's receipt: dark ink on a light ground, in a
// shop that is dark everywhere else.

import { BAND, ORDERS_CSS, UPRIGHT } from "../orders.css";
import { LapisStyle } from "./skin";
import { cloth, CUT_OUT, GOLD, LIT, SHADE, swept, velvet, WALL, WELL } from "./velvet";

const ROOT = "[data-store-root]";
const CUT = `img${CUT_OUT}`;
/** A photo a shop took itself. */
const OWN = `img:not(${CUT_OUT})`;
const on = (...parts: string[]) => `${ROOT} :is(${parts.map((p) => `[data-dressed=${p}]`).join()})`;
const page = (part: string) => `${ROOT}:has(>main>div>.schn-section>[data-dressed=${part}])`;

const LINES = on("cart", "order");
const GO = `${on("cart", "sum", "empty", "form", "thanks", "track")} .bg-bk-primary`;
const SIDE = `${on("sum", "form", "thanks", "track")} :is([data-soft-whatsapp],[data-side])`;
const IN_ROOM = on("thanks", "track");
const STAGE = `${IN_ROOM}>div>[data-order-stage]`;
const LYING = `${STAGE}>[data-thanks-pieces]`;
const PARCEL = `${STAGE}>[data-order-parcel]`;
const TRACK_IN = `${on("track")}>div`;
/** The tracker before it has an order to show. */
const ASKING = `${TRACK_IN}:has(>form)`;
const TRACK_BAR = `${on("track")} [data-track-bar]`;
const ORDERS = `${TRACK_IN}>[data-track-orders]`;
/** Where the shopper reads their own number and address once more. */
const CHECK = `${on("thanks")}>div>[data-self-confirm=open]`;
/** The cart of somebody whose pieces go into a basket shared with others. */
const PART = `${on("group")} [data-group-part]`;
const FEW = `${on("empty")} [data-empty-pieces]`;
const BESIDE_FEW = `${on("empty")}>div:has(>[data-empty-pieces])`;

/** The receipt is made of the velvet's own colour, one nearly white and one
 *  deep, so it reads whatever the shop's colours are. */
const ink = (share: number) => `color-mix(in srgb,var(--print) ${share}%,var(--paper))`;
const ON_PAPER = `--bk-surface:var(--paper);--bk-surface-alt:${ink(7)};--bk-ink:var(--print);--bk-ink-soft:${ink(84)};--bk-ink-faint:${ink(68)};--bk-divider:${ink(16)};--bk-focus-ring:var(--print);--bk-primary-text:var(--print);--bk-primary-display:var(--print);--bk-success:#1a6a43;--bk-success-text:#1a6a43;--bk-ink-on-success:#fff;--bk-danger:#b3261e;--bk-danger-text:#b3261e;--bk-field:#fff;--bk-field-bare:#fff;--bk-scheme:light;--o-field:${ink(9)};--o-chip:#fff;--o-title:var(--print);color-scheme:light;color:var(--print)`;
/** The sheet, with the row of holes where it was torn from its book. */
const SHEET = `border-radius:0 0 .25rem .25rem;background:radial-gradient(circle at 50% 0,var(--hole) .1875rem,transparent .21875rem) 50% 0/.75rem .25rem repeat-x,var(--paper);box-shadow:${swept(".0625rem", 14, 60)}`;

/** A shop's own photo in a round gold locket. */
const LOCKET = (rim: string, step: string) =>
  `aspect-ratio:1;border-radius:50%;padding:${rim};background:${GOLD};object-fit:cover;box-shadow:${swept(step, 4, 58)}`;

/** `--pill` is the gold button's height, `--foot` the room under it. */
const BASE = `
${LIT}
${ROOT}{${SHADE};--o-top:3.5rem;--o-bar:4.25rem;--o-panel-w:clamp(23rem,33vw,44rem);--o-panel:transparent;--o-title:var(--bk-primary-display,var(--bk-primary));--o-tile-a:transparent;--o-tile-b:transparent;--o-field:var(--bk-surface-alt);--o-strip:var(--bk-surface);--o-side:color-mix(in srgb,var(--bk-ink) 16%,var(--bk-surface));--o-on-side:var(--bk-ink);--o-face:var(--bk-font-display);--paper:color-mix(in srgb,var(--bk-surface) 4%,#fff);--print:var(--lit-print,color-mix(in srgb,var(--bk-surface) 38%,#000));--hole:color-mix(in srgb,var(--bk-surface) 76%,#000);--now:color-mix(in srgb,var(--bk-surface) 72%,var(--print))}
${ROOT} [data-dressed]{--t1-go:var(--bk-primary);--t1-on-go:var(--bk-on-primary);--t1-r:var(--bk-radius-input);--line:1.22;--rib:.5rem;--deep:.4375rem;--pill:3.25rem;--foot:calc(.5rem + env(safe-area-inset-bottom,0px))}
${on("cart", "sum", "group", "form", "order", "thanks", "track")}{--bk-font-display:var(--bk-font-body)}
${ROOT} [data-dressed]:lang(en){--line:1}
${ROOT} [data-dressed] :is(h1,h2),${on("thanks")} [data-thanks-said]>p:first-child,${on("track")} :is(form>p,[data-track-says]>p:first-child){font-family:var(--o-face)}
${ROOT} [data-dressed]:not([data-dressed=form]) h1 .fit>span>span{text-shadow:${swept(".0085em")}}
`;

/** What was picked, each in a place of its own. */
const PLACES = `
${LINES} ul{gap:var(--rib);padding:0 var(--rib) var(--rib)}
${LINES} li:nth-child(n){position:relative;isolation:isolate;overflow:hidden;${WELL}}
${LINES} li::after{${WALL}}
${LINES} li ${CUT}{padding:7% 5% 3%;object-fit:contain}
${LINES} li>div:first-child>div:nth-last-child(2)>p:last-child:not(:first-child),${on("order")} li>div:first-child>span{color:var(--bk-primary-display,var(--bk-primary));font-weight:700}
${on("order")} li>div:first-child>div:nth-last-child(2)>p:last-child:not(:first-child){color:inherit;font-weight:500}
`;

/** The first words of a piece that stand beside its photo, at the top of its
 *  place, clear the shadow the wall throws there. */
const CLEAR = `{${LINES} li>div:first-child>div:nth-last-child(2)>p:first-child{margin-top:calc(var(--deep) * .7)}}`;
const TOP_WORDS = `
@media (max-width:639px){${on("cart")} li:not(:only-child)>div:first-child>div:nth-last-child(2)>p:first-child{margin-top:calc(var(--deep) * .7)}}
@container t1-tile (min-aspect-ratio:1.15) and (min-width:26rem)${CLEAR}
@container t1-tile (min-width:41rem)${CLEAR}
@container t1-tile (min-aspect-ratio:1.4) and (max-width:26rem)${CLEAR}
@container t1-tile (min-aspect-ratio:1.4) and (max-width:26rem){
${BAND("46%")}
${LINES} li>div:first-child>div:nth-last-child(2){padding:1rem 1.125rem 0}
${LINES} li>div:first-child>:last-child{padding:.25rem;padding-inline:.375rem 1.125rem}
${on("order")} li>div:first-child>span:last-child{padding-inline-start:1.125rem}
}
`;

/** One rounded gold button, and beside it the way to write to the shop, in a
 *  strip of their own, as on the product page. */
const STRIP = `background:var(--o-strip);box-shadow:0 -1px 0 color-mix(in srgb,var(--o-on-side) 16%,transparent)`;
const STRIP_HIGH = "calc(.5rem + var(--pill) + var(--foot))";
const BAR = `
${GO}{min-height:var(--pill);padding:.25rem 1.125rem;border-radius:var(--t1-r)}
${GO}:hover{background:color-mix(in srgb,var(--t1-go) 88%,#fff)}
${GO}:focus-visible{outline:3px solid var(--o-on-side);outline-offset:3px}
${GO}>span>span:first-child>:first-child{font-size:1.0625rem;font-weight:700}
${GO}>span>span:first-child>:nth-child(2){font-size:1.375rem;font-weight:700}
${SIDE}{width:var(--pill);min-height:var(--pill);padding:0;border-radius:var(--t1-r)}
${SIDE}:focus-visible{outline:3px solid var(--o-on-side);outline-offset:3px}
${on("sum")}>div:last-child{gap:.5rem;padding:.5rem .75rem var(--foot);${STRIP}}
${PART} a{min-height:var(--pill);font-size:1.0625rem;font-weight:700}
${PART} [data-group-faces]>[style]{border-color:var(--bk-surface)}
${on("form", "thanks")}>div::after{content:"";grid-area:-2/1/auto/-1;align-self:end;position:sticky;bottom:0;z-index:19;height:${STRIP_HIGH};${STRIP}}
${on("form")}>div::after{margin-inline:calc(var(--pad) * -1)}
${on("form")} form>div:has(>[type=submit]):nth-child(n),${on("form")} form>[data-soft-whatsapp]:nth-child(n){bottom:var(--foot);align-self:end;margin-block:0 var(--foot)!important}
${on("form")} form>div:has(>[type=submit]):nth-child(n){margin-inline:calc(var(--edge) - var(--pad)) .5rem!important}
${on("form")} form>div:has(>[type=submit]):last-child,${on("form")} form>[data-soft-whatsapp]:nth-child(n){margin-inline-end:calc(var(--edge) - var(--pad))!important}
${on("thanks")}>div>div:last-child>:is(.bg-bk-primary,[data-soft-whatsapp]){bottom:var(--foot);align-self:end;margin:0 var(--edge) var(--foot)}
${on("thanks")}>div>div:last-child>[data-soft-whatsapp]{margin-inline-start:0}
${on("thanks")}>div>div:last-child>[data-soft-whatsapp]+.bg-bk-primary{margin-inline-end:.5rem}
${CHECK}>button{bottom:var(--foot);width:auto;margin-inline:var(--edge)}
${CHECK}>[role=alert]{margin-inline:var(--edge)}
${TRACK_BAR}{gap:.5rem;padding:.5rem var(--edge) var(--foot);${STRIP}}
${on("empty")}>div>.bg-bk-primary{position:sticky;bottom:var(--foot);z-index:20;width:auto;margin:.5rem .75rem var(--foot);--bk-font-display:var(--bk-font-body)}
${BESIDE_FEW}>.bg-bk-primary{bottom:var(--foot)}
${on("empty")}>div::after{content:"";order:1;position:sticky;bottom:0;z-index:19;height:${STRIP_HIGH};margin-top:calc(${STRIP_HIGH} * -1);${STRIP}}
`;

/** The receipt. `--edge` is where it starts, `--pad` where its words do. */
const RECEIPT = `
${on("form", "thanks", "track")}{--edge:.75rem;--pad:calc(var(--edge) + 1rem);--out:1rem}
${on("form")}{position:relative;isolation:isolate;padding-top:1.125rem;${ON_PAPER}}
${on("form")}::before{content:"";position:absolute;z-index:-1;inset:0 var(--edge) calc(var(--bar) + .75rem);${SHEET}}
${IN_ROOM}>div{position:relative;isolation:isolate}
${IN_ROOM}>div>:not([data-order-stage]){${ON_PAPER}}
${IN_ROOM}>div::before{content:"";position:absolute;grid-area:2/1/-1/-1;z-index:-2;inset:-1.25rem var(--edge) calc(var(--bar) + .75rem);${SHEET}}
${STAGE}{z-index:-3}
${on("thanks")} [data-thanks-said]>p:first-child{font-size:2rem;line-height:1.35}
${on("track")} [data-track-says]>p:first-child{font-size:1.625rem;font-weight:900;line-height:1.45}
${on("track")} form>p{font-size:1.25rem;font-weight:900}
${TRACK_IN}>[data-track-steps]>[aria-current],${ORDERS}>[aria-pressed=true]{background:var(--now)}
${ORDERS}{gap:.25rem;margin-inline:var(--edge);background:none}
${ORDERS}>[aria-pressed=false]{background:var(--o-field)}
`;

/** The parcel is a jeweller's box: the receipt's own paper, taped in gold,
 *  standing in the same sun. */
const card = (share: number) => `color-mix(in srgb,var(--paper) ${share}%,var(--print))`;
const u = (n: number) => `calc(${n}*var(--u))`;
const roll = (paper: string, tape: string) =>
  `radial-gradient(circle,transparent 0 ${u(8.5)},${paper} ${u(9)} ${u(11.5)},color-mix(in srgb,var(--bk-primary) 62%,#2a1600) ${u(12)} ${u(13)},${tape} ${u(13.5)})`;
const BOX = `
${PARCEL} .p-front{background:linear-gradient(${card(96)},${card(90)})}
${PARCEL} .p-right{background:linear-gradient(${card(70)},${card(62)})}
${PARCEL} .p-in-back{background:linear-gradient(${card(60)},${card(48)})}
${PARCEL} .p-in-left{background:linear-gradient(${card(70)},${card(55)})}
${PARCEL} .p-in-bottom{background:${card(42)}}
${PARCEL} .p-flap{background:var(--paper);box-shadow:inset 0 0 0 .5px ${card(70)}}
${PARCEL} .p-flap::after{background:var(--print)}
${PARCEL} .p-marks{color:var(--print);opacity:.4}
${PARCEL} .p-label{color:var(--print);box-shadow:0 0 0 .5px ${card(76)},0 1px 1.5px ${card(50)}}
${PARCEL} .p-tape{background:${GOLD}}
${PARCEL} .p-tape-end path{fill:color-mix(in srgb,var(--bk-primary) 78%,#2a1600)}
${PARCEL} .p-roll i{background:${roll(card(80), "var(--bk-primary)")}}
${PARCEL} .p-roll i:last-child{background:${roll("var(--paper)", "color-mix(in srgb,var(--bk-primary) 80%,#fff)")}}
${PARCEL} .bk-parcel-shadow{left:${u(62)};top:${u(96)};width:${u(196)};height:${u(108)};margin:0;border-radius:0;background:color-mix(in srgb,var(--shade) 60%,transparent);clip-path:polygon(0 72%,58% 0,100% 34%,46% 100%)}
`;

const PHONE = `
@media (max-width:1023px){
:is(${page("cart")},${page("form")},${page("empty")})>main{${cloth("m", "72svh", { start: "3.5rem" })}}
:is(${page("cart")},${page("empty")})>main{display:block}
${on("form")}>div{grid-template-rows:repeat(24,auto) minmax(2.25rem,1fr) auto}
${on("order")}>div{align-items:flex-end;gap:.75rem;min-height:0;padding:.75rem .75rem 0}
${on("order")}>div>div.divide-dashed{align-items:flex-end;gap:.75rem;min-width:0}
${on("order")} ul{flex:1;min-width:0;padding:0;gap:0;overflow:visible;z-index:1;margin-bottom:-1.125rem}
${on("order")} li:nth-child(n){flex:1 1 0;min-width:0;max-width:7.5rem;overflow:visible;border-radius:0;background:none}
${on("order")} li::after{content:none}
${on("order")} li+li{margin-inline-start:-1rem}
${on("order")} li>div:first-child>div:nth-last-child(3){width:100%;height:6.5rem;background:none;overflow:visible}
${on("order")} li ${CUT}{padding:0}
${on("order")} li ${OWN}{inset:auto 0 0!important;width:min(100%,5.75rem)!important;height:auto!important;margin-inline:auto;${LOCKET(".1875rem", ".0625rem")}}
${on("order")}>div>div.divide-dashed>div{flex:none;min-width:0;padding-bottom:.75rem}
${on("order")} .divide-dashed .justify-between{flex-direction:column;align-items:flex-start;gap:0;padding:0}
${on("order")} .divide-dashed .justify-between>span{font-size:.875rem;line-height:1.5}
${on("order")} .divide-dashed .justify-between>span:last-child{font-size:1.0625rem}
${STAGE}{${cloth("m", "calc(var(--free) + var(--over))")}}
${on("track")}:has(form){--free:clamp(14rem,100svh - var(--t1-promo,0px) - var(--o-top) - var(--bar) - 16rem - var(--more,0px),38rem)}
${on("track")} form>label+:is(label,button){margin-bottom:1.75rem}
${PARCEL}{margin-block:.5rem 2.75rem}
}
@media (max-width:1023px) and (max-height:740px){
${PARCEL}{margin-block:0 2rem}
${STAGE}>h1 .fit.fit{--fit-max:calc(var(--free) * .38 / var(--stack))}
${LYING}:nth-child(n){display:flex}
${LYING}:nth-child(n)>span:nth-child(n){width:min(96cqh,100cqw / var(--n));height:100cqh}
}
`;

/** The thanks: what was ordered lies in the light, under the one large word. */
const ANSWERS = `
${IN_ROOM}{--line:1.12}
${LYING}{margin:0 .75rem 1.5rem}
${LYING}[data-thanks-pieces="4"]{column-gap:1.5rem}
${LYING}>span{overflow:visible}
${LYING} ${CUT}{object-fit:contain}
${LYING} ${OWN}{inset:0!important;width:min(100%,100cqh)!important;height:auto!important;margin:auto;${LOCKET("2.4%", ".1875rem")}}
@media (max-width:639px) and (min-height:741px){
${STAGE}>[data-thanks-pieces="4"]:nth-child(n){grid-template-columns:repeat(2,minmax(0,8.75rem));justify-content:center}
${LYING}[data-thanks-pieces="4"]>span ${OWN},${LYING}[data-thanks-pieces="3"]>span+span ${OWN}{width:min(100%,49cqh)!important}
}
@media (prefers-reduced-motion:no-preference){
${LYING}>span{animation:t1l-lay .55s cubic-bezier(.3,.9,.4,1) backwards}
${[1, 2, 3, 4].map((n) => `${LYING}>:nth-child(${n}){animation-delay:${200 + n * 130}ms}`).join("")}
}
@keyframes t1l-lay{from{opacity:0;transform:translate(-3%,-9%) scale(1.16)}}
`;

/** A computer: the receipt lies on the side one reads from, and holds the gold
 *  button itself; the velvet and what lies on it stay while it is read. `--lip`
 *  is the room under the paper, `--in` the paper around the button. */
const COMPUTER = `
@media (min-width:1024px){
${ROOT}{--o-top:4.5rem;--o-bar:5.25rem}
${ROOT} [data-dressed]{--rib:clamp(.75rem,1.05vw,1.5rem);--deep:clamp(.5rem,.95vw,1.375rem);--pill:clamp(3.5rem,4.2vw,5rem);--foot:clamp(1.25rem,3svh,2.5rem);--bar:calc(var(--pill) + var(--foot))}
:is(${page("cart")},${page("form")})>main{${cloth("d", "var(--h)", { start: "4rem" })}}
${on("empty")}{${cloth("d", "var(--h)", { start: "4rem" })}}
${LINES} ul{padding:.5rem 0 var(--rib);padding-inline-end:var(--rib)}
${on("cart")}>div:first-child{position:static;margin:0}
${ROOT}:has([data-together] label){--o-under:33rem}
${on("sum")}:has([data-together] label){background:linear-gradient(transparent,var(--bk-surface) 2rem)}
${UPRIGHT(`${on("cart")} li:only-child:has(${CUT})>div:first-child`)}
${on("order")} li>div:first-child>span:last-child{padding-inline-end:calc(var(--deep) + .75rem);padding-bottom:1rem}
${on("order")}>div>div.divide-dashed>div:nth-child(2){background:linear-gradient(transparent,var(--bk-surface) 45%)}
${on("sum")}>div:last-child{padding:0 var(--pad) var(--foot);background:none;box-shadow:none}
${GO}>span>span:first-child>:first-child{font-size:clamp(1.0625rem,1.3vw,1.625rem)}
${GO}>span>span:first-child>:nth-child(2){font-size:clamp(1.375rem,1.7vw,2.125rem)}
${on("form", "thanks", "track")}{--edge:clamp(1rem,1.5vw,1.75rem);--in:clamp(1rem,1.3vw,1.625rem);--lip:1rem;--pad:calc(var(--edge) + var(--in));--out:var(--in);--side:calc(var(--pill) + var(--pad))}
${on("form")}{padding-top:0}
${on("form")}>div{padding-top:1.5rem}
${on("form")}::before{inset:.5rem var(--edge) var(--lip)}
${on("form")}>div::after,${IN_ROOM}>div::after{content:"";grid-area:-2/1/auto/-1;align-self:end;position:sticky;bottom:0;z-index:19;height:calc(var(--lip) + var(--in) * 2 + var(--pill));margin-bottom:var(--lip);border-radius:0 0 .25rem .25rem;background:linear-gradient(transparent,var(--paper) 1rem);box-shadow:none}
${on("form")}>div::after{margin-inline:calc(var(--edge) - var(--pad))}
${IN_ROOM}>div::after{grid-column:1/3;margin-inline:var(--edge);--paper:inherit}
${on("form")} form>div:has(>[type=submit]):nth-child(n),${on("form")} form>[data-soft-whatsapp]:nth-child(n){bottom:calc(var(--lip) + var(--in));margin-bottom:calc(var(--lip) + var(--in))!important}
${on("form")} form>div:has(>[type=submit]):nth-child(n){margin-inline-start:0!important}
${on("form")} form>div:has(>[type=submit]):last-child,${on("form")} form>[data-soft-whatsapp]:nth-child(n){margin-inline-end:0!important}
${on("thanks")}>div>div:last-child>:is(.bg-bk-primary,[data-soft-whatsapp]){bottom:calc(var(--lip) + var(--in));margin:0 var(--pad) calc(var(--lip) + var(--in))}
${CHECK}>button{bottom:calc(var(--lip) + var(--in));margin-inline:var(--pad)}
:is(${CHECK}>[role=alert],${on("form")} form>:is([role=alert],[role=status]):not([data-sorry-credit],.sr-only)):nth-child(n){bottom:calc(var(--lip) + var(--in) + var(--pill) + .5rem);margin:0 var(--pad) .5rem;padding-inline:1.125rem;border-radius:var(--t1-r)}
${on("form")} form>:is([role=alert],[role=status]):nth-child(n):nth-child(n){margin-inline:0!important}
${on("thanks")}>div>div:last-child>[data-soft-whatsapp]{margin-inline-start:0}
${on("thanks")}>div>div:last-child>[data-soft-whatsapp]+.bg-bk-primary{margin-inline-end:.5rem}
${TRACK_BAR}{bottom:calc(var(--lip) + var(--in));margin:0 var(--pad) calc(var(--lip) + var(--in));padding:0;background:none;box-shadow:none}
${on("form", "thanks", "track")} :is([data-soft-whatsapp],[data-side]){background:var(--o-field);color:var(--bk-ink)}
${STAGE}{overflow:visible;background:none}
${STAGE}::before{content:"";position:absolute;z-index:-1;inset-block:0;inset-inline:calc(var(--o-panel-w) * -1) 0;${velvet("d")}}
${STAGE}>h1 .fit.fit{--fit-max:calc(var(--free) * .4 / var(--stack))}
${STAGE}>h1:nth-child(n)+[data-thanks-pieces]:nth-child(n){--least:44%;margin-bottom:calc(1.75rem + var(--t1-promo,0px))}
${IN_ROOM}>div::before{grid-area:1/1/-1/3;inset:calc(var(--over) + .5rem) var(--edge) var(--lip)}
${on("thanks")} [data-thanks-said]>p:first-child{font-size:clamp(1.75rem,min(3vw,5vh),3.5rem)}
${STAGE}+*{padding-top:calc(var(--over) + 2rem)}
${STAGE}+[data-track-orders]{margin:calc(var(--over) + 2rem) var(--pad) 0}
${STAGE}+a[data-self-confirm=done]{margin-top:calc(var(--over) + 2rem);padding-top:.75rem}
${ASKING}{grid-template-rows:repeat(25,auto) minmax(0,1fr)}
${ASKING}::before{grid-area:1/1/-2/3;inset-block-end:0}
${ASKING}::after{content:none}
${on("track")} form>p{padding-top:calc(var(--over) + 2rem);font-size:clamp(1.375rem,1.9vw,2.25rem);line-height:1.35}
${on("track")} form>p+*{align-self:auto}
${on("track")} form>label+:is(label,button){margin-bottom:0}
${on("track")} form>[data-track-bar]{grid-area:auto/1/auto/3;position:static;margin:1.25rem var(--pad) var(--in)}
${on("empty")}>div::after{content:none}
${on("empty")}>div>.bg-bk-primary{width:calc(var(--o-panel-w) - var(--pad) * 2);margin:0 var(--pad) var(--foot)}
${FEW}{gap:var(--rib);padding:.5rem 0 var(--rib);padding-inline-end:var(--rib);grid-auto-rows:minmax(calc((var(--h) - .5rem - var(--rib) * 2 - var(--t1-promo,0px)) / 2),auto)}
${FEW}>.t1l-well:nth-child(n){grid-column:auto}
${FEW} .t1l-well-photo:nth-child(n){aspect-ratio:auto;min-height:9rem}
${FEW}>.t1l-well:only-child{grid-column:1/-1;flex-direction:row}
${FEW}>:only-child .t1l-well-photo:nth-child(n){flex:0 0 58%}
${FEW}>:only-child .t1l-well-words{flex:1;align-self:end}
${FEW}>:only-child .t1l-well-name{font-size:clamp(1.25rem,1.9vw,2.5rem);font-weight:600}
${FEW}>:only-child .t1l-well-price{font-size:clamp(1.5rem,2.4vw,3rem)}
}
@media (min-width:1024px) and (max-width:1199px){
${GO}{padding-inline:.875rem}
${GO}>span>span:first-child>:nth-child(2){font-size:1.1875rem}
}
@media (min-width:1536px){
${LINES} ul:has(>:nth-child(5)){grid-template-columns:repeat(6,minmax(0,1fr))}
${LINES} ul:has(>:nth-child(5))>:nth-child(n){grid-column:span 2}
${LINES} ul:has(>:nth-child(5))>:is(:first-child:nth-last-child(3n+2),:first-child:nth-last-child(3n+2)+*,:first-child:nth-last-child(3n+1),:first-child:nth-last-child(3n+1)~:nth-child(-n+4)){grid-column:span 3}
}
`;

/** A few of the shop's pieces beside an empty cart, in places of their own. */
const NONE = `
${FEW}{--t1-plus:var(--bk-primary);--t1-on-plus:var(--bk-on-primary);gap:var(--rib);padding:0 var(--rib) var(--rib)}
@media (max-width:1023px){
${FEW} .t1l-well-name{font-size:.9375rem;font-weight:500}
${FEW} .t1l-well-price{font-size:min(1.25rem,(50vw - 6.25rem) / (var(--chars) * .58 + 1.25))}
}
`;

const CSS = `${ORDERS_CSS}${BASE}${PLACES}${TOP_WORDS}${BAR}${RECEIPT}${BOX}${ANSWERS}${NONE}${PHONE}${COMPUTER}`.replace(/\n/g, "");

export function LapisOrders({ cards }: { cards?: boolean }) {
  return (
    <>
      {cards && <LapisStyle />}
      <style href="bk-t1_lapis-orders" precedence="bk-sections">
        {CSS}
      </style>
    </>
  );
}
