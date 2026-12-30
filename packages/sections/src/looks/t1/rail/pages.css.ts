// The quiet pages on the abaya shop's wall. The questions are paper signs, each
// hanging from the one above on two strings, the first one from the rail: press
// one and it swings as a sign does. A policy is one long sheet on two brass
// clips, and so is a photo the shop took itself. Our own needs no frame: two
// hands hang an abaya on the page's own rail.

import { HEAD, LIST, PAGES_CSS, PHOTO, QUIET, ROW, SHEET as POLICY, TOLD } from "../pages.css";
import { BEAM, CLIPS, flat, LEAF, ON_PAPER, ON_RAIL, rod, SHADE, shade, SHEET } from "./brass";

const ROOT = "[data-store-root]";
const STORY = `${TOLD}>div`;
/** Our photo. Its wall is cut away; its rail lies `.0524` of the photo's width
 *  under its edge and is `.0208` thick, its shadow lies at `.1069`. */
const ITS = ':has([src*="t1_rail%2Fabout"],[src*="t1_rail/about"])';
const OURS = `${TOLD}${ITS}`;
const HANDS = `${OURS}${PHOTO.slice(TOLD.length)}`;
/** A photo of the shop's own: a print on two clips. */
const PRINT = `${TOLD}:not(${ITS})>div:has(>:nth-child(2))`;
/** The arms come in from above and from the right, so on a computer it stands
 *  there in every language. */
const RTL = ":has(.items-end.text-right)";
const WORDS = "div>div:first-child";

/** The brass of its rail, so that the page's own runs on from it unseen. */
const ITS_BRASS =
  "linear-gradient(#aa985d 0,#735e1f 3%,#644e15 7%,#7f6933 10%,#8e7843 17%,#a79152 23%,#c7b167 27%,#e3cd7e 30%,#bfa75a 33%,#b29a56 40%,#9c874a 43%,#604b1a 47%,#4c370c 50%,#513706 57%,#6a4b0c 60%,#a48035 63%,#bd9138 70%,#bb9136 80%,#ad8328 83%,#b89739 93%,#937820 97%,#6e5c10)";

/** In a dark shop the sun falls on the wall behind it, or its shadow would be
 *  paler than the wall. */
const LIT = `${ROOT}[data-bk-scheme=dark] ${OURS.slice(ROOT.length + 1)}>div::after`;

/** Where the two meet the photo has all but come in. */
const JOINT = "linear-gradient(90deg,#000 calc(100% - var(--pic)*.027),transparent)";

/** A brass ring in the paper, `--in` from its sides. */
const RING = "radial-gradient(circle,#4a3a12 .125rem,#c9a35c .1563rem .28rem,transparent .3125rem)";
const ring = (x: string, y: string) => `${RING} ${x} ${y}/.75rem .75rem no-repeat`;
const LEFT = "var(--in)";
const RIGHT = "calc(100% - var(--in))";
const TOP = "calc(var(--in) - .75rem)";
const BOTTOM = "calc(100% - var(--in) + .75rem)";
const cord = (at: string) => `${flat("var(--cord)")} ${at} 0/1.5px 100% no-repeat`;

/** Pages that begin with a rail under the shop's bar: its own brass edge
 *  shows once the page has moved. */
const first = (...types: string[]) =>
  `@supports (animation-timeline:scroll()){${ROOT}:has(>main>div:first-of-type>:is(${types
    .map((t) => `[data-section-type=${t}]`)
    .join()})) .t1-head::before{animation:t1-solid linear both;animation-timeline:scroll(root);animation-range:0 2.5rem}}`;

export const RAIL_PAGES = `${PAGES_CSS}
${QUIET}{${SHADE};${ON_RAIL};--cord:color-mix(in srgb,var(--bk-ink) 72%,var(--bk-surface));--edge:.75rem;--in:1.0625rem;--gap:1.375rem;--drop:2.125rem;--q-title:var(--bk-primary-display,var(--bk-primary));--q-line:1.2;--q-go:var(--bk-primary);--q-on-go:var(--bk-on-primary)}
${LIST}{position:relative;display:grid;gap:var(--gap);margin-top:1rem;padding:calc(var(--rail) + var(--rod) + var(--drop)) var(--edge) 1rem;background:${rod("var(--rail)")};perspective:50rem}
${ROW}{position:relative;transform-origin:50% calc(var(--gap)*-1);background:${ring(LEFT, TOP)},${ring(RIGHT, TOP)},${ring(LEFT, BOTTOM)},${ring(RIGHT, BOTTOM)},var(--bk-surface);box-shadow:0 0 0 1px ${shade(12)},.625rem .75rem 2px ${shade(38)};${ON_PAPER}}
${ROW}:last-child{background:${ring(LEFT, TOP)},${ring(RIGHT, TOP)},var(--bk-surface)}
${ROW}::before{content:"";position:absolute;bottom:calc(100% - var(--in) + .375rem);inset-inline:calc(var(--in) + .375rem - .75px);height:calc(var(--gap) + var(--in)*2 - .75rem);background:${cord("0")},${cord("100%")};filter:drop-shadow(.4375rem .4375rem .5px ${shade(32)});pointer-events:none}
${ROW}:first-child::before{height:calc(var(--drop) + var(--in) + var(--rod) - .375rem)}
${ROW}>summary{padding:1.375rem 1.125rem 1.25rem}
${ROW}>p{padding:0 1.125rem 1.875rem}
${POLICY}{margin-top:1rem;padding:calc(var(--leaf) + 2.75rem) calc(var(--edge) + 1.125rem) 3.25rem;${ON_PAPER}}
${POLICY}::before{content:"";position:absolute;inset:0;z-index:-1;${SHEET}}
${POLICY}::after{content:"";position:absolute;${CLIPS}}
${PHOTO}{overflow:visible;background:none;box-shadow:.75rem .875rem 0 ${shade(40)}}
${STORY}{position:relative;isolation:isolate}
${HANDS}{width:var(--pic);aspect-ratio:1440/1584;margin:0;box-shadow:none}
${OURS} img{object-fit:contain!important;-webkit-mask-image:linear-gradient(90deg,transparent,#000 9%);mask-image:linear-gradient(90deg,transparent,#000 9%)}
${OURS}>div::before{content:"";position:absolute;order:-9999;top:calc(var(--pic)*.0524);height:calc(var(--pic)*.0864);background:${ITS_BRASS} 0 0/100% calc(var(--pic)*.0208) no-repeat,linear-gradient(90deg,${shade(49)} calc(100% - var(--pic)*.09),transparent) 0 calc(var(--pic)*.0545)/100% calc(var(--pic)*.0319) no-repeat;-webkit-mask-image:${JOINT};mask-image:${JOINT}}
${LIT}{content:"";position:absolute;z-index:-1;pointer-events:none;${BEAM("max(9rem,40vw)")}}
@media (max-width:1023px){
${TOLD}{padding-top:0}
${TOLD}>${WORDS}>:is(h1,h2,p,div,a):nth-child(n){margin-inline:var(--pad)}
${TOLD}>${WORDS}>p{grid-row:2}
${TOLD}>${WORDS}>:is(h1,h2){grid-row:3}
${PRINT}{background:${rod("var(--rail)")}}
${PRINT}::after{content:"";position:absolute;grid-area:1/1;${CLIPS}}
${PHOTO}{grid-area:1/1;aspect-ratio:1;margin:var(--leaf) calc(var(--edge) + .25rem) 2.5rem var(--edge)}
${OURS}{--pic:min(100vw,60svh + 6rem)}
${LIT}{grid-area:1/1/2/2;inset:0 0 -5rem}
${HANDS}{justify-self:right}
${OURS}>div::before{grid-area:1/1;left:0;right:calc(var(--pic)*.91)}
}
@media (min-width:1024px){
${QUIET}{--rail:2rem;--rod:.625rem;--fall:1.75rem;--gap:1.75rem;--drop:2.75rem;--in:1.25rem;background:${rod("var(--rail)")}}
${HEAD}{margin-top:4.5rem}
${LIST}{margin-top:0;padding:calc(var(--rail) + var(--rod) + var(--drop) - 1.5rem) 0 1rem;background:none}
${ROW}>summary{padding:1.625rem 1.75rem 1.5rem}
${ROW}>p{padding:0 1.75rem 2.25rem}
${POLICY}{--rail:.5rem;--leaf:calc(var(--rail) + var(--rod)*1.125);--g:calc(var(--rod)*6.9);margin-top:0;padding:calc(var(--leaf) + 3.75rem) clamp(2.5rem,4vw,5rem) 4rem}
${POLICY}::before{background:${LEAF}}
${TOLD}{--q-size:clamp(3.5rem,7vw,9.5rem)}
${TOLD}>${WORDS}{padding-block:calc(var(--rail) + var(--fall) + 2.5rem) 3rem}
${STORY}{--edge:0px}
${PRINT}::after{content:"";position:absolute;grid-area:1/2;${CLIPS}}
${PHOTO}{margin:var(--leaf) 0 3rem}
${OURS}{--pic:min(52vw,(100svh - var(--t1-promo,0px) - 4.5rem)/1.06);padding-bottom:0;background:none}
${OURS}>div{grid-template-columns:minmax(0,1fr) calc(var(--pic) - 2rem)}
${OURS}${RTL}>div{grid-template-columns:calc(var(--pic) - 2rem) minmax(0,1fr)}
${OURS}${RTL}>${WORDS}{grid-area:1/2}
${LIT}{grid-area:1/1/-1/-1;inset:0 -2rem}
${HANDS}{justify-self:right;align-self:start;margin-right:-2rem}
${OURS}${RTL}>div>div:nth-child(2){grid-area:1/1}
${OURS}>div::before{left:-2rem;right:calc(var(--pic)*.91 - 2rem)}
}
${first("brand_story")}
@media (min-width:1024px){${first("faq_contact_split", "policy_content")}}
@media (prefers-reduced-motion:no-preference){
${ROOT}:not([data-bk-motion=reduce]) ${ROW.slice(ROOT.length + 1)}[open]{animation:t1r-poke .95s cubic-bezier(.3,.6,.4,1)}
}
@keyframes t1r-poke{20%{rotate:x -10deg}48%{rotate:x 6deg}74%{rotate:x -3deg}to{rotate:x 0deg}}
`;
