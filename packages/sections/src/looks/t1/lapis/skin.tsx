// =====================================================================
// The Lapis look's stylesheets
// =====================================================================
// A jeweller's shop in hard sun: velvet of one bright blue, gold for the
// large words and for the one thing to press, pearl for the rest, and one
// crisp shadow to the lower right of everything that lies on it. The brand
// kit carries the colours, so a merchant's own palette repaints all of it.
//
// `LapisStyle` dresses the look's own pieces and nothing else, because any
// store can place them; each piece prints it, and React keeps one copy a
// page. `LapisShopStyle` dresses the shop around them (header, menu, footer,
// cart, order form) and is printed only by the look's own header and footer.
// =====================================================================

import { FIT_CSS } from "../../../helpers/fit";
import { HEARD_ONLY, PROMO_CSS } from "../page-parts";
import { catalogCss } from "../catalog.css";
import { pagesOpeningWith, shopCss } from "../shop.css";
import { CUT_OUT, ENGRAVED, GOLD, LIT, EDGE, SHADE, sunk, swept, sweptWide, velvet, WALL, WELL } from "./velvet";
import { ENDING_CSS } from "./ending.css";
import { MENU_CSS } from "./menu.css";
import { LAPIS_PAGES } from "./pages.css";
import { LAPIS_STAGE } from "./stage.css";
import { DOTS, lead, titleFace } from "../title-face";

const ROOT = "[data-store-root]";

/** The large gold words, with the hard shadow of the things on the velvet. */
const TITLE = `
.t1l-gold{--line:${lead(1.25)};color:var(--bk-primary-display,var(--bk-primary));font-weight:900;line-height:var(--line)}
.t1l-gold .fit{line-height:var(--line)}
.t1l-gold .fit>span>span{text-shadow:${sweptWide(.0375)}}
.t1l-gold-short.fit{display:none}
@media (min-width:1024px){
.t1l-gold{--line:${lead(1.09)}}
.t1l-gold-long.fit{${HEARD_ONLY}}
.t1l-gold-short.fit{display:flex}
}
`;

/** A piece as it lies: straight on the ground, in a round gold locket, or as
 *  an engraved gold plate. */
const LYING = `
:is(.t1l-tray,.t1l-case,.t1l-mirror,.t1l-moment,[data-piece-stage=lapis]){--t1-go:var(--bk-primary);--t1-on-go:var(--bk-on-primary);--t1-title-weight:900;${SHADE}}
.t1l-lies{position:absolute;inset:0;display:block}
.t1l-lies>span:not(.fit){position:absolute;inset:0}
.t1l-lies img{object-fit:contain}
.t1l-lies:not([data-cut]){inset:6%;border-radius:50%;background:${GOLD};box-shadow:${swept(".2em", 4, 60)}}
.t1l-lies:not([data-cut])>span:not(.fit){inset:2.6%;border-radius:50%;overflow:hidden;box-shadow:0 0 0 1px color-mix(in srgb,var(--shade) 50%,transparent)}
.t1l-lies:not([data-cut]) img{object-fit:cover}
.t1l-plate{display:grid;align-content:center;padding:19%;line-height:${lead(1.24)};${ENGRAVED}}
`;

/** A page that opens on the velvet: the header lies over it. */
const OPEN = pagesOpeningWith("[data-jewel-tray],.t1l-dept", "lapis");

/** The opening. `--R` is the radius of the magnifying glass, `--ax`/`--ay` the
 *  place it comes to rest on, over the first piece; places are given for a
 *  page read from the right and mirrored for one read from the left. The glass
 *  photo: its rim is .28707 of the photo's width around (.7036, .294). */
const TRAY = `
.t1l-tray{--top:3.5rem;--lay:1rem;--H:max(calc(100svh - var(--t1-promo,0px) - var(--top)),32rem);--R:min(35cqw,20.6cqh);--ax:52cqw;--ay:min(50cqh,100cqh - 11.2rem - var(--R));--lx:var(--ax);--in:-1;position:relative;isolation:isolate;overflow:clip;color:var(--bk-ink)}
.t1l-tray[data-ltr]{--lx:calc(100cqw - var(--ax));--in:1}
.t1l-scene{position:relative;height:var(--H);container-type:size;overflow:clip}
:is(.t1l-scene,.t1l-copy)::before{content:"";position:absolute;inset:calc(var(--R) * -.56);z-index:-1;${velvet("m")}}
.t1l-title{--fit-max:calc(13cqh / var(--long) / var(--line));position:absolute;top:var(--lay);inset-inline:4cqw;text-align:center}
.t1l-piece{position:absolute;left:var(--x);top:var(--y);width:calc(var(--R) * 1.14 * var(--k,1));aspect-ratio:1;translate:-50% -50%;font-size:calc(var(--R) * .115)}
[data-ltr] .t1l-piece{left:calc(100cqw - var(--x))}
[data-place="0"]{--x:var(--ax);--y:var(--ay)}
[data-place="1"]{--x:14cqw;--y:32cqh;--k:.98}
[data-place="2"]{--x:86cqw;--y:30.5cqh}
[data-place="3"]{--x:88.5cqw;--y:60.5cqh;--k:.96}
[data-place="4"]{display:none}
a.t1l-piece{-webkit-touch-callout:none;transition:opacity .2s}
a.t1l-piece:focus-visible{outline:none}
.t1l-scene:has(>[data-glass=laid]) a[data-on]{opacity:0}
.t1l-room{position:absolute;inset:calc(var(--lay) + 13cqh + var(--R) * 1.02) calc(var(--R) * 1.03) calc(11.2rem + var(--R));pointer-events:none}
.t1l-lens{position:absolute;left:0;top:0;z-index:2;width:0;height:0;transform:translate(var(--lx),var(--ay));touch-action:pan-y;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;cursor:grab}
.t1l-lens[data-glass=held]{cursor:grabbing}
.t1l-lens-in{position:absolute;transition:scale .3s cubic-bezier(.3,1.4,.5,1)}
.t1l-lens[data-glass=held] .t1l-lens-in{scale:1.035}
:is(.t1l-rim,.t1l-lens-shade){position:absolute;left:calc(var(--R) * -2.451);top:calc(var(--R) * -1.0321);width:calc(var(--R) * 3.4835);aspect-ratio:1670/1683;transform-origin:70.36% 29.17%;background:url(/looks/t1/lens.webp) 0 0/100% 100%;pointer-events:none}
[data-ltr] :is(.t1l-rim,.t1l-lens-shade){transform:scaleX(-1)}
.t1l-lens-shade{background-image:url(/looks/t1/lens-shadow.webp);translate:calc(var(--R) * .17) calc(var(--R) * .2);transition:translate .3s cubic-bezier(.3,1.4,.5,1)}
.t1l-lens[data-glass=held] .t1l-lens-shade{translate:calc(var(--R) * .25) calc(var(--R) * .3)}
.t1l-glass{position:absolute;left:calc(var(--R) * -.947);top:calc(var(--R) * -.931);width:calc(var(--R) * 1.9);aspect-ratio:1;border-radius:50%;overflow:hidden;isolation:isolate}
.t1l-glass::after{content:"";position:absolute;inset:0;border-radius:50%;background:radial-gradient(70% 45% at 30% 12%,rgb(255 255 255/.3),transparent 70%),radial-gradient(closest-side,transparent 78%,color-mix(in srgb,var(--shade) 42%,transparent))}
.t1l-scene:has(>.t1l-piece:focus-visible) .t1l-glass{outline:3px solid var(--bk-ink);outline-offset:-3px}
.t1l-copy{position:absolute;left:50%;top:50%;width:100cqw;height:100cqh;transform-origin:0 0;transform:scale(var(--z)) translate(calc(var(--lx) * -1),calc(var(--ay) * -1))}
.t1l-copy .t1l-lies:not([data-cut]){inset:-2%}
.t1l-open{position:absolute;left:calc(var(--R) * -1);top:calc(var(--R) * -1);width:calc(var(--R) * 2);aspect-ratio:1;border-radius:50%;cursor:inherit}
.t1l-grip{position:absolute;left:0;top:0;width:calc(var(--R) * 2.5);height:calc(var(--R) * .56);transform-origin:0 0;transform:rotate(135deg) translate(calc(var(--R) * .95),-50%)}
[data-ltr] .t1l-grip{transform:rotate(45deg) translate(calc(var(--R) * .95),-50%)}
.t1l-buy{position:absolute;z-index:3;inset:auto 1rem .875rem;display:grid;gap:.625rem;pointer-events:none}
.t1l-buy a{pointer-events:auto}
.t1l-who{width:fit-content;max-width:62%}
.t1l-name{unicode-bidi:isolate;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-size:1.375rem;font-weight:800;line-height:1.45;text-wrap:balance;${DOTS}}
.t1l-price{display:block;font-size:1.125rem;font-weight:500;line-height:1.5}
.t1l-go{display:flex;align-items:center;justify-content:center;min-height:3.375rem;padding-inline:1.5rem;border-radius:var(--bk-radius-input);background:var(--bk-primary);color:var(--bk-on-primary);font-size:1.0625rem;font-weight:600;white-space:nowrap;transition:background-color .15s,transform .15s}
.t1l-go:hover{background:color-mix(in srgb,var(--bk-primary) 88%,#fff)}
.t1l-go:active{transform:translateY(1px)}
.t1l-go:focus-visible{outline:3px solid var(--bk-ink);outline-offset:3px}
[data-jewel-tray="1"]{--R:min(41cqw,23cqh)}
[data-jewel-tray="2"] [data-place="1"]{--x:86cqw;--y:30cqh}
@media (min-width:1024px){
.t1l-tray{--top:4.5rem;--lay:1.25rem;--R:min(34cqh,19cqw);--ax:32.5cqw;--ay:52cqh}
:is(.t1l-scene,.t1l-copy)::before{${velvet("d")}}
.t1l-title{--fit-max:min(22cqh,(100cqh - var(--lay) - 15rem) / var(--short) / var(--line));top:calc(var(--lay) + 2.5cqh);inset-inline:2.8cqw auto;width:42.5cqw;text-align:start}
[data-place="1"]{--x:7.6cqw;--y:29cqh;--k:1.02}
[data-place="2"]{--x:6.5cqw;--y:66cqh;--k:.98}
[data-place="3"]{--x:53cqw;--y:80cqh;--k:1.04}
[data-place="4"]{display:block;--x:67.2cqw;--y:82cqh;--k:.73}
.t1l-room{inset:calc(var(--R) * 1.03) calc(27cqw + var(--R) * .92) calc(var(--R) * .62) calc(var(--R) * 1.03)}
[data-ltr] .t1l-room{inset:calc(var(--R) * 1.03) calc(var(--R) * 1.03) calc(var(--R) * .62) calc(27cqw + var(--R) * .92)}
.t1l-buy{inset:auto auto 5.4svh;inset-inline-start:2.8vw;gap:.875rem;justify-items:start;width:24vw}
.t1l-who{max-width:none}
.t1l-name{font-size:min(2.6vw,4.6svh)}
.t1l-price{font-size:clamp(1.25rem,1.6vw,2rem)}
.t1l-go{min-width:14.5rem;min-height:clamp(3.5rem,4.2vw,5rem);padding-inline:2.5rem;font-size:clamp(1.0625rem,1.3vw,1.625rem)}
[data-jewel-tray="1"]{--R:min(40cqh,22cqw);--ax:30cqw}
[data-jewel-tray="2"] [data-place="1"]{--x:55cqw;--y:78cqh}
[data-jewel-tray="3"] [data-place="2"]{--x:55cqw;--y:79cqh;--k:1.04}
}
@media (hover:hover){
a.t1l-piece .t1l-lies{transition:transform .35s cubic-bezier(.3,1.4,.5,1)}
a.t1l-piece:hover .t1l-lies{transform:translate(-1%,-2.5%) scale(1.03)}
}
@media (prefers-reduced-motion:no-preference){
.t1l-lens{animation:t1l-in 1.5s cubic-bezier(.25,.8,.25,1) .1s backwards}
.t1l-copy{animation:t1l-in-copy 1.5s cubic-bezier(.25,.8,.25,1) .1s backwards}
.t1l-who{animation:t1l-who .3s cubic-bezier(.2,.8,.3,1)}
.t1l-copy .t1l-lies:not([data-cut]) img{transition:transform .8s cubic-bezier(.3,.7,.2,1)}
}
@keyframes t1l-in{from{transform:translate(calc(var(--lx) + var(--in) * 80cqw),calc(var(--ay) + 40cqh))}}
@keyframes t1l-in-copy{from{transform:scale(var(--z)) translate(calc(var(--lx) * -1 - var(--in) * 80cqw),calc(var(--ay) * -1 - 40cqh))}}
@keyframes t1l-who{from{opacity:0;transform:translateY(.375rem)}}
`;

/** Lets a drawing go down its height. */
const fades = (stops: string) => `-webkit-mask-image:linear-gradient(${stops});mask-image:linear-gradient(${stops})`;

/** The mirror on its counter. `--W` is the width of the stand's photo, and
 *  everything of the mirror is a share of it: the disc lies around (.5, .4338)
 *  of it with a radius of .4281, and the whole thing is 1.285 high. The photo is
 *  cut at .7355 of its height: the fork above turns with the disc, the pole and
 *  the foot below stay. Its shadow is one drawing, laid twice: upright on the
 *  wall, and leaning over on the counter; along the pole the one fades into the
 *  other. */
const MIRROR = `
.t1l-mirror{--W:min(clamp(56vw,(100svh - 18.25rem) / 1.285,86vw),36rem);--dx:calc(var(--W) * .075);--dy:calc(var(--W) * .085);position:relative;isolation:isolate;overflow:clip;display:grid;grid-template:repeat(4,auto)/minmax(0,1fr);justify-items:center;padding:1.5rem 1rem 1rem;background:radial-gradient(90% 70% at 12% 0,color-mix(in srgb,#fff 17%,transparent),transparent),linear-gradient(140deg,transparent 45%,color-mix(in srgb,var(--shade) 34%,transparent)),var(--bk-surface-alt);color:var(--bk-ink)}
.t1l-counter{position:absolute;grid-area:3/1/5/2;inset:calc(var(--W) * -.25) -1rem -1rem;z-index:-1;${velvet("m")}}
.t1l-counter::before{content:"";position:absolute;inset:auto 0 calc(100% - 1px);height:1.25rem;background:linear-gradient(to top,color-mix(in srgb,var(--shade) 40%,transparent),transparent)}
.t1l-mirror-title{--fit-max:3.75rem;grid-row:1;width:100%;text-align:center}
.t1l-stand{grid-row:2;position:relative;width:var(--W);aspect-ratio:1200/1542;margin-top:.375rem}
.t1l-stand>i{position:absolute;pointer-events:none}
.t1l-foot{inset:0;background:url(/looks/t1/mirror-stand.webp) 0 0/100% 100%;clip-path:inset(73% 0 0)}
.t1l-fork{position:absolute;left:-7.557%;top:.063%;width:115.11%;height:108.8%;background:url(/looks/t1/mirror-stand.webp) 0 0/100% 135.96% no-repeat;pointer-events:none}
:is(.t1l-turn-shade,.t1l-foot-shade){left:calc(var(--W) * -.03665);top:calc(var(--W) * -.03665);width:107.33%;aspect-ratio:600/759;background:url(/looks/t1/mirror-shadow.webp) 0 0/100% 100%}
.t1l-turn-shade{margin:var(--dy) 0 0 var(--dx);${fades("#000 72.7%,transparent 75.1%")}}
.t1l-foot-shade{transform-origin:50% 97%;transform:translate(3%,1.4%) skewX(-8deg) scaleY(.79);${fades("transparent 72.4%,rgb(0 0 0/.72) 73.9%,#000 75.4%")}}
.t1l-swing{position:absolute;left:6.565%;top:calc(var(--W) * -.00055);width:86.87%;aspect-ratio:1;border-radius:50%;perspective:calc(var(--W) * 2.4);touch-action:pan-y;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
.t1l-edge{position:absolute;inset:0;transform:scaleX(0)}
.t1l-edge::before,.t1l-edge::after{content:"";position:absolute;background:linear-gradient(90deg,color-mix(in srgb,#ecc873 40%,#fff),#c79a45 45%,#6d4a17)}
.t1l-edge::before{inset:50% 49.2% -9%}
.t1l-edge::after{inset:1% 48.6%;border-radius:1rem}
.t1l-swing:focus-visible{outline:3px solid var(--bk-ink);outline-offset:3px}
.t1l-disc,.t1l-ring{position:absolute;inset:0;border-radius:50%}
.t1l-disc{will-change:transform}
.t1l-ring{background:url(/looks/t1/mirror-frame.webp) 0 0/100% 100%}
:is(.t1l-view,.t1l-shine){position:absolute;inset:5%;border-radius:50%;overflow:hidden}
.t1l-view{background:var(--bk-surface-alt);opacity:0}
.t1l-view[data-on]{opacity:1}
.t1l-view img{object-fit:cover;object-position:50% 24%}
.t1l-view[data-cut] img{padding:12%;object-fit:contain}
.t1l-shine{background:radial-gradient(75% 42% at 32% 7%,rgb(255 255 255/.26),transparent),radial-gradient(closest-side,transparent 82%,color-mix(in srgb,var(--shade) 46%,transparent));pointer-events:none}
.t1l-shine i{position:absolute;inset:0 -60%;background:linear-gradient(100deg,transparent 36%,rgb(255 255 255/.55) 48% 52%,transparent 64%);opacity:0}
.t1l-laid{grid-row:3;display:flex;justify-content:center;gap:.375rem;width:100%;margin-top:.25rem}
.t1l-laid li{flex:0 1 4.75rem}
.t1l-laid button{position:relative;display:block;width:100%;aspect-ratio:1;border-radius:50%;font-size:.375rem;-webkit-tap-highlight-color:transparent}
.t1l-laid button::before{content:"";position:absolute;inset:14%;border-radius:50%;box-shadow:${sunk(".1875rem")};opacity:0;transition:opacity .25s}
.t1l-laid [aria-pressed=true]::before{opacity:1}
.t1l-laid .t1l-lies{transition:transform .4s cubic-bezier(.3,1.4,.5,1),opacity .2s}
.t1l-laid [aria-pressed=true] .t1l-lies{opacity:0;transform:translateY(-35%) scale(1.15)}
.t1l-laid button:focus-visible{outline:3px solid var(--bk-ink)}
.t1l-worn{grid-row:4;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:1rem;width:100%;margin-top:.75rem}
.t1l-worn .t1l-who{max-width:none}
.t1l-worn .t1l-name{font-size:1.25rem}
.t1l-stand+.t1l-worn{margin-top:1.75rem}
:is(.t1l-laid,.t1l-worn){position:relative}
@media (min-width:640px) and (max-width:1023px){
.t1l-mirror{--W:min((100svh - 21rem) / 1.285,36rem)}
.t1l-mirror-title{--fit-max:6rem}
.t1l-worn{max-width:var(--W)}
}
@media (min-width:1024px){
.t1l-mirror{--H:clamp(28rem,min(100svh - 4.5rem,56vw),90rem);--W:calc(var(--H) * .665);height:var(--H);grid-template:minmax(0,1fr) auto calc(var(--H) * .27)/auto minmax(0,1fr);column-gap:7vw;justify-items:start;padding:0}
.t1l-counter{grid-area:3/1/4/3;inset:0;${velvet("d")}}
.t1l-counter::before{height:2.5rem}
.t1l-stand{grid-area:1/1/4/2;align-self:end;margin:0;margin-block-end:calc(var(--H) * .055);margin-inline-start:5vw}
.t1l-mirror-title{--fit-max:min(calc(var(--H) * .21),10vw);grid-area:1/2;align-self:end;width:auto;justify-self:stretch;margin-inline-end:3vw;text-align:start}
.t1l-mirror>.t1l-worn{grid-area:2/2;display:flex;align-items:end;gap:3vw;width:auto;margin:calc(var(--H) * .03) 0 calc(var(--H) * .05)}
.t1l-worn .t1l-who{max-width:24vw}
.t1l-worn .t1l-name{font-size:min(2.6vw,4.6svh)}
.t1l-laid{grid-area:3/2;align-items:center;justify-content:start;gap:1.25vw;margin:0}
.t1l-laid li{flex:none;width:min(calc(var(--H) * .2),9vw)}
.t1l-laid button{font-size:.625rem}
}
@media (hover:hover){
.t1l-laid button:not([aria-pressed=true]):hover .t1l-lies{transform:translate(-1%,-6%) scale(1.05)}
}
`;

/** Where a photo of ours meets a page as dark as its own wall, the edge melts. */
const DARK = "[data-store-root]:not([data-bk-scheme=light])";
const MELTS = `${DARK} [data-melts].t1l-moment`;
const melt = (mask: string) => `-webkit-mask-image:${mask};mask-image:${mask}`;

/** The photo of someone wearing the pieces, and the departments in words. */
const MOMENT = `
.t1l-moment{position:relative;isolation:isolate;overflow:clip;background:var(--bk-surface-alt);color:var(--bk-ink)}
.t1l-moment-words{padding:2rem 1rem .5rem}
.t1l-moment .t1l-gold{--fit-max:5.5rem}
.t1l-moment-body{margin-top:.5rem;max-width:34rem;font-size:1rem;line-height:1.7}
.t1l-moment ul{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 1rem;margin-top:.5rem}
.t1l-moment li a{display:flex;align-items:center;min-height:3rem;font-size:clamp(1.125rem,(50vw - 1.5rem)/(var(--longest)*.46*var(--bk-display-wide,1.15)),1.625rem);font-weight:800;line-height:1.35;transition:color .2s,transform .35s cubic-bezier(.3,1.4,.5,1)}
.t1l-moment li a:focus-visible{outline:3px solid currentColor;outline-offset:2px}
.t1l-moment-photo{position:relative;aspect-ratio:1/1.08}
.t1l-moment-photo img{object-fit:cover;object-position:var(--focus,50%) 0}
${MELTS} .t1l-moment-photo{${melt("linear-gradient(transparent,#000 8%)")}}
@media (min-width:1024px){
.t1l-moment{--H:clamp(30rem,min(100svh - 4.5rem,56vw),90rem);display:grid;align-items:center}
.t1l-moment-words{padding:3rem 3vw}
.t1l-moment .t1l-gold{--fit-max:calc(var(--H) * .24)}
.t1l-moment .t1l-gold-long.fit{position:static;width:100%;height:auto;overflow:visible;clip-path:none}
.t1l-moment .t1l-gold-short.fit{display:none}
.t1l-moment-body{font-size:clamp(1.0625rem,1.3vw,1.75rem)}
.t1l-moment ul{display:block;margin-top:calc(var(--H) * .025)}
.t1l-moment li a{width:fit-content;min-height:0;font-size:calc(min(3.3vw,var(--H) * .072)*var(--t1-snug,1));line-height:1.42}
.t1l-moment:has(>.t1l-moment-photo){height:var(--H);grid-template-columns:minmax(0,2fr) minmax(0,3fr)}
.t1l-moment-photo{height:100%;aspect-ratio:auto}
${MELTS} .t1l-moment-photo{${melt("linear-gradient(to left,transparent,#000 22%)")}}
${MELTS}[class*=ltr] .t1l-moment-photo{${melt("linear-gradient(to right,transparent,#000 22%)")}}
${MELTS}[data-side]:has(>.t1l-moment-photo){grid-template-columns:minmax(0,1fr)}
${MELTS}[data-side]:nth-child(n) .t1l-moment-photo{position:absolute;inset:0;z-index:-1;${melt("none")}}
${MELTS}[data-side] .t1l-moment-words{width:44vw}
${MELTS}[data-side=right] .t1l-moment-words{margin:0 0 0 auto}
${MELTS}[data-side=left] .t1l-moment-words{margin:0 auto 0 0}
}
@media (hover:hover){
.t1l-moment li a:hover{color:var(--bk-primary-display,var(--bk-primary));transform:translate(-1%,-6%)}
}
`;

/** The jeweller's tray. A phone lays two places in a row and a large one
 *  across at the start; a catalogue starts with two rows of pairs, so four
 *  pieces are seen at once, and lays the large one after them. A computer starts on a place two rows high, with four,
 *  three or two beside it, and goes on in rows of three: whatever the number
 *  of pieces, no place is left empty. A catalogue that has more to load has
 *  loaded a multiple of three. */
const GRID = "[data-store-root] .t1l-wells";
/** One piece in the tray; the number of pieces is a multiple of three; a place
 *  half as wide as the tray and one row high, with its words beside the photo. */
const ONE = `${GRID}>:only-child`;
const THREES = `${GRID}:is(:has(>.t1l-well:nth-child(3n):last-child),:has(>[data-load-more]))`;
const BIG = `${GRID}>:is(:first-child,:nth-child(2):last-child)`;
const LONG = `${THREES}>:nth-child(n+2):nth-child(-n+3),${GRID}:has(>:nth-child(3n+1):last-child)>:nth-child(2)`;

/** What an empty search offers instead: its pieces in places of the same tray. */
const NEAR_ROW = ".t1l-case [data-search-wish]>div:not(:last-child) ul";
const NEAR = `${NEAR_ROW}>li`;
const NEAR_WELLS = `
${NEAR_ROW}{gap:var(--rib);padding:0 var(--rib) var(--rib)}
${NEAR}:nth-child(n){position:relative;isolation:isolate;display:flex;overflow:hidden;${WELL}}
${NEAR}::after{${WALL}}
${NEAR}>a{flex:1}
${NEAR}>a>div:first-child{aspect-ratio:1/1.04}
${NEAR} img${CUT_OUT}{inset:10% 5% 0!important;width:90%!important;height:90%!important;object-fit:contain}
${NEAR}>a>span>span+span{font-family:var(--bk-font-body)}
${NEAR}>a>span>span+span>bdi{color:var(--bk-primary-display,var(--bk-primary))}
@media (min-width:1024px){
${NEAR_ROW}{padding:0 var(--rib) var(--rib)}
${NEAR}>a>div:first-child{aspect-ratio:auto}
}
@media (hover:hover){
${NEAR} img${CUT_OUT}{transition:transform .45s cubic-bezier(.3,1.4,.5,1)}
${NEAR}>a:hover img${CUT_OUT}{transform:translate(-1%,-2.5%) scale(1.03)}
}
`;

/** Two or one large place on a computer. A place this high ends below the
 *  first screen, so its words are one strip that waits at the screen's foot,
 *  and it never climbs over the top `HOLDS` of its photo. */
const TALL = `${GRID}:has(>:nth-child(2))>:is(:first-child,:nth-child(2):last-child)`;
const HOLDS = "18rem";

/** The places that lie across a phone's tray: the large one, and a last one
 *  that would lie alone. */
const PAIRED = ".t1l-case:has([data-catalog-rail]) .t1l-wells:has(>:nth-child(5))";
const ACROSS = `:is(.t1l-wells>:first-child:not(${PAIRED}>*),${PAIRED}>:nth-child(5),.t1l-wells>:nth-child(even):not(:has(~.t1l-well)))`;
/** The departments are small places sunk into the velvet, like those of the
 *  pieces; in the open one lies a plate of gold. */
const TABS = ".t1l-case [data-catalog-rail]";
const PLACES = `
${TABS}{padding-bottom:.375rem}
${TABS} button{border-radius:var(--t1-r)!important;background:var(--bk-surface-alt)!important;box-shadow:${sunk(".1875rem")}}
${TABS} [aria-pressed=true]{background:${GOLD}!important;color:var(--bk-on-primary)!important;box-shadow:${swept(".0625rem", 4, 56)}}
@media (hover:hover){${TABS} button:not([aria-pressed=true]):hover{background:color-mix(in srgb,var(--bk-ink) 14%,var(--bk-surface-alt))!important}}
`;

const CASE = `
section:has(>.t1l-case){padding-inline:0;padding-bottom:0}
section:has(>.t1l-case .t1l-dept){padding-top:0}
.t1l-case{--t1-sheet:var(--bk-surface-alt);--t1-opt:var(--bk-surface);--t1-photo:var(--bk-surface);--t1-r:min(var(--bk-radius-input,0px),.625rem);--t1-tab:color-mix(in srgb,var(--bk-ink) 82%,var(--bk-surface));--t1-more:var(--bk-primary);--t1-on-more:var(--bk-on-primary);--t1-plus:var(--bk-primary);--t1-on-plus:var(--bk-on-primary);--t1-on:var(--bk-primary);--t1-on-text:var(--bk-on-primary);--rib:.5rem;--deep:.4375rem;color:var(--bk-ink)}
.t1l-case [data-catalog-grid]>:not(.t1l-wells){padding-inline:1rem}
${catalogCss(".t1l-case")}
${PLACES}
${NEAR_WELLS}
.t1l-head{padding:0 1rem .75rem}
.t1l-big{color:var(--bk-primary-display,var(--bk-primary));font-size:clamp(2.5rem,12vw,3.75rem);font-weight:900;line-height:1.35;text-wrap:balance;text-shadow:${swept(".013em")}}
.t1l-sub{max-width:34rem;font-size:1rem;font-weight:500;line-height:1.6;text-wrap:balance}
.t1l-wells{--plate:2.75rem;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--rib);padding-inline:var(--rib)}
.t1l-well{position:relative;isolation:isolate;display:flex;flex-direction:column;min-width:0;overflow:hidden;${WELL}}
.t1l-well::after{${WALL}}
.t1l-well-photo{position:relative;flex:1 0 auto;aspect-ratio:1/.98;container-type:size;font-size:.5rem}
.t1l-well-photo>span{position:absolute;inset:0}
.t1l-well-photo img{object-fit:cover}
.t1l-well-photo[data-cut]>.t1l-well-piece{inset:9% 6% 1%;transition:transform .45s cubic-bezier(.3,1.4,.5,1),opacity .3s}
.t1l-well-photo[data-cut]>.t1l-well-piece img{object-fit:contain}
.t1l-well-photo>.t1l-plate{inset:7% 0 0;width:min(78cqw,80cqh);height:min(78cqw,80cqh);margin:auto}
.t1l-well-worn{display:none}
.t1l-well-worn img{object-position:50% 30%}
.t1l-well-worn::after{content:"";position:absolute;inset:auto 0 0;height:1px;background:${EDGE}}
[data-out] .t1l-well-piece{opacity:.42}
.t1l-well-words{position:relative;flex:none;padding:.625rem .75rem 0 1rem}
[class*=rtl]>.t1l-well .t1l-well-words{padding:.625rem 1rem 0 .75rem}
.t1l-well-name{unicode-bidi:isolate;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-size:.9375rem;font-weight:500;line-height:1.55;${DOTS}}
.t1l-well-name::after{content:"";position:absolute;inset:-100vh 0 0;z-index:1}
.t1l-well-name:focus-visible{outline:none}
.t1l-well:has(.t1l-well-name:focus-visible){outline:3px solid var(--bk-ink);outline-offset:-3px}
.t1l-well-made{display:flex;flex-wrap:wrap;align-items:center;gap:0 .75rem;font-size:.8125rem;line-height:1.6}
.t1l-well-made i{width:.875rem;height:.875rem;margin-block:.25rem;border-radius:50%;box-shadow:inset 0 0 0 1px rgb(255 255 255/.4)}
.t1l-well-cost{display:flex;flex-wrap:wrap;align-items:baseline;align-content:center;gap:0 .625rem;min-height:var(--plate);padding-inline-end:calc(var(--plate) - .375rem)}
.t1l-well-cost b{color:var(--bk-danger);font-size:.8125rem;font-weight:700;line-height:1.5}
[data-out] .t1l-well-cost{padding-inline-end:0}
[data-out] .t1l-well-cost b{color:inherit}
.t1l-well-price{color:var(--bk-primary-display,var(--bk-primary));font-size:min(1.25rem,(50vw - 5rem) / (var(--chars) * .58 + 1.5));font-weight:700;line-height:1.6}
.t1l-well .t1l-well-plus{position:absolute;inset-inline-end:0;bottom:0;width:var(--plate);height:var(--plate);border-radius:0;border-start-start-radius:var(--t1-r);box-shadow:${swept(".1875rem", 3, 50)}}
.t1l-well .t1l-well-plus:focus-visible{outline:3px solid var(--bk-on-primary);outline-offset:-6px}
.t1l-well .t1l-well-plus:active{scale:none;background:color-mix(in srgb,var(--t1-plus) 82%,#000)}
.t1l-more{width:calc(100% - var(--rib) * 2);min-height:4.75rem!important;margin-inline:var(--rib);justify-content:space-between;padding-inline:1.25rem;border-radius:min(var(--bk-radius-input,0px),.625rem);background:var(--bk-primary);color:var(--bk-on-primary);font-size:1.5rem;font-weight:800;transition:background-color .15s}
.t1l-more .material-symbols-outlined{font-size:1.875rem}
.t1l-more:focus-visible{outline:3px solid currentColor;outline-offset:-6px}
.t1l-case>div:has(>.t1l-more){margin-top:var(--rib);padding-bottom:var(--rib)}
.t1l-dept{--line:${lead(1.18)};position:relative;isolation:isolate;overflow:clip;display:grid;align-content:end;justify-items:start;gap:.375rem;min-height:calc(var(--lay,0px) + 13rem);margin-bottom:.75rem;padding:calc(var(--lay,0px) + .5rem) 1rem 1.125rem}
.t1l-dept::before{content:"";position:absolute;inset:0;z-index:-2;${velvet("m")}}
.t1l-dept h1{--fit-max:4.5rem;width:100%;color:var(--bk-primary-display,var(--bk-primary));font-weight:900;line-height:var(--line)}
.t1l-dept h1 .fit>span>span{text-shadow:${sweptWide(.0475)}}
.t1l-dept[data-piece] h1{width:64%}
.t1l-dept-piece{position:absolute;inset-inline-end:-6%;top:calc(var(--lay,0px) - .5rem);z-index:-1;width:min(52%,17rem);aspect-ratio:1;font-size:1rem}
@media (max-width:767px){
.t1l-well${ACROSS}{grid-column:1/-1}
.t1l-well${ACROSS} .t1l-well-photo{aspect-ratio:1/.92}
.t1l-well${ACROSS} [data-cut]:has(>.t1l-well-worn)>.t1l-well-piece{display:none}
.t1l-well${ACROSS} [data-cut]>.t1l-well-worn{display:block}
.t1l-well${ACROSS} .t1l-well-name{font-size:1.125rem;font-weight:600}
.t1l-well${ACROSS} .t1l-well-price{font-size:1.5rem}
.t1l-well${ACROSS}:first-child .t1l-well-photo{aspect-ratio:1/.98}
}
@media (min-width:768px){
.t1l-case{--rib:clamp(.75rem,1.05vw,1.5rem);--deep:clamp(.5rem,.95vw,1.375rem)}
.t1l-case [data-catalog-grid]>:not(.t1l-wells){padding-inline:2rem}
.t1l-head{padding:0 2rem 1.25rem}
.t1l-big{font-size:clamp(3.5rem,6vw,7.5rem);line-height:1.3}
.t1l-wells{grid-template-columns:repeat(12,minmax(0,1fr))}
.t1l-well{grid-column:span 4}
.t1l-well-photo{aspect-ratio:1/.84;font-size:.75rem}
.t1l-well-price{font-size:min(1.25rem,(25vw - 5.25rem) / (var(--chars) * .58 + 1.5))}
${GRID}>:first-child{grid-area:span 2/span 6}
${GRID}>:first-child .t1l-well-photo{flex:1 1 0;min-height:0;aspect-ratio:auto}
${GRID}>:first-child [data-cut]:has(>.t1l-well-worn)>.t1l-well-piece{display:none}
${GRID}>:first-child [data-cut]>.t1l-well-worn{display:block}
${GRID}>:nth-child(n+2):nth-child(-n+5){grid-column:span 3}
${GRID}:has(>:nth-child(3n+1):last-child)>:nth-child(2){grid-column:span 6}
${GRID}:has(>:nth-child(3n+1):last-child)>:nth-child(5){grid-column:span 4}
${THREES}>:nth-child(n+2):nth-child(-n+3){grid-column:span 6}
${THREES}>:nth-child(n+4):nth-child(-n+5){grid-column:span 4}
:is(${ONE},${LONG}){flex-direction:row}
:is(${ONE},${LONG}) .t1l-well-photo{flex:0 0 56%;aspect-ratio:1/.98}
:is(${ONE},${LONG}) .t1l-well-words{flex:1;align-self:end;min-width:0}
${ONE}{grid-area:auto/1/auto/-1}
${ONE} .t1l-well-photo{aspect-ratio:1/.8}
${GRID}:has(>:nth-child(2):last-child)>:nth-child(n){grid-area:auto/span 6}
@media (max-width:1023px){
:is(${LONG}) .t1l-well-price{font-size:min(1.25rem,(21.5vw - 4.5rem) / (var(--chars) * .58 + 1.5))}}
.t1l-more{min-height:7rem!important;padding-inline:2.25rem;font-size:2.5rem}
.t1l-more .material-symbols-outlined{font-size:2.75rem}
.t1l-dept{min-height:calc(var(--lay,0px) + clamp(16rem,24vw,30rem));margin-bottom:1.5rem;padding:calc(var(--lay,0px) + 1rem) 2rem 2rem}
.t1l-dept::before{${velvet("d")}}
.t1l-dept h1,.t1l-dept[data-piece] h1{--fit-max:clamp(5rem,10vw,13rem);width:56%}
.t1l-dept-piece{inset-inline-end:6vw;top:calc(var(--lay,0px) * .7);width:auto;height:calc(100% - var(--lay,0px) * .7 + 1.5%)}
}
@media (min-width:1024px){
section:has(>.t1l-case [data-catalog-rail]):not(:has(.t1l-dept)){padding-top:1.75rem}
.t1l-wells{--plate:clamp(2.75rem,3.2vw,4.25rem)}
.t1l-well-words,[class*=rtl]>.t1l-well .t1l-well-words{padding:.75rem 1.25rem 0}
.t1l-well-name{font-size:clamp(.9375rem,1.15vw,1.625rem)}
.t1l-well-made{font-size:clamp(.8125rem,.9vw,1.25rem)}
.t1l-well-price{font-size:min(clamp(1.25rem,1.6vw,2.25rem),(25vw - 7rem) / (var(--chars) * .58 + 1.5))}
:is(${LONG}) .t1l-well-price{font-size:min(clamp(1.25rem,1.6vw,2.25rem),(21.5vw - 6rem) / (var(--chars) * .58 + 1.5))}
.t1l-sub{font-size:clamp(1rem,1.1vw,1.625rem)}
:is(${ONE},${LONG}) .t1l-well-name{font-size:clamp(1.0625rem,1.45vw,2.125rem)}
${BIG} .t1l-well-words{padding:.75rem 2rem 0}
${BIG} .t1l-well-name{font-size:clamp(1.25rem,2vw,3rem);font-weight:600}
${BIG} .t1l-well-made{font-size:clamp(.9375rem,1.15vw,1.625rem)}
${BIG} .t1l-well-price{font-size:clamp(1.625rem,2.5vw,3.5rem)}
${TALL}{overflow:clip;padding-top:${HOLDS}}
${TALL} .t1l-well-photo{margin-top:-${HOLDS}}
${TALL} .t1l-well-words{--plate:clamp(3.5rem,4vw,5.25rem);--t1-swift-at:100%;z-index:2;position:sticky;bottom:0;display:flex;flex-wrap:wrap;align-items:baseline;gap:0 1rem;padding-top:.625rem;border-radius:0;border-end-start-radius:inherit;border-end-end-radius:inherit;background:var(--bk-surface-alt);box-shadow:${sunk("var(--deep)", "0")},0 -1px 0 ${EDGE}}
${TALL} .t1l-well-cost{margin-inline-start:auto}
}
@media (min-width:1024px) and (max-height:50rem){
.t1l-head{padding-bottom:.75rem}
.t1l-big{font-size:clamp(3rem,4.25vw,6rem)}
}
@media (min-width:1024px) and (hover:hover){
.t1l-well:hover [data-cut]>.t1l-well-piece{transform:translate(-1%,-2.5%) scale(1.03)}
.t1l-well-worn{display:block;opacity:0;scale:1.05;transition:opacity .35s,scale .6s cubic-bezier(.2,.8,.2,1)}
${GRID}>:first-child [data-cut]>.t1l-well-worn,.t1l-well:hover .t1l-well-worn{opacity:1;scale:none}
.t1l-well:hover [data-cut]:has(>.t1l-well-worn)>.t1l-well-piece{opacity:0}
.t1l-more:hover{background:color-mix(in srgb,var(--bk-primary) 88%,#fff)}
}
`;

/** The shop around the velvet. */
const CHROME = `
.t1-head,.t1-foot{--head-weight:800;${SHADE}}
.t1-head{--count:var(--bk-primary);--on-count:var(--bk-on-primary);--menu:var(--bk-surface);--on-menu:var(--bk-ink)}
.t1-head-word{color:var(--bk-ink)}
${shopCss(OPEN)}
${OPEN} :is(.t1l-tray,.t1l-dept){--top:0px;--lay:3.5rem}
${MENU_CSS}
${ENDING_CSS}
@media (min-width:1024px){
${OPEN} :is(.t1l-tray,.t1l-dept){--lay:4.5rem}
}
`;

/** The shared sections in the look's clothes. */
const SHARED = `
${ROOT} [data-section-type=announcement_bar]>div{border:0!important;background:var(--bk-secondary)!important;color:var(--bk-words-on-secondary,var(--bk-on-secondary))!important}
`;

const sheet = (...parts: string[]) => parts.join("").replace(/\n/g, "");
const PIECES_CSS = sheet(LIT, FIT_CSS, PROMO_CSS, TITLE, LYING, TRAY, MIRROR, CASE, MOMENT, LAPIS_STAGE);
const SHOP_CSS = sheet(titleFace(1.15), CHROME, SHARED, LAPIS_PAGES);

export function LapisStyle() {
  return (
    <style href="bk-t1_lapis" precedence="bk-sections">
      {PIECES_CSS}
    </style>
  );
}

export function LapisShopStyle() {
  return (
    <>
      <LapisStyle />
      <style href="bk-t1_lapis-shop" precedence="bk-sections">
        {SHOP_CSS}
      </style>
    </>
  );
}
