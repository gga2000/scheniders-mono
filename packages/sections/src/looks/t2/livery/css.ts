// Livery's page-wide skin: open sky, two racing stripes and the number plate.

import { foldsOver, UNFOLD } from "../fold";
import { FILLS_BOX } from "../kit";
import { behindHeader, evenGround, FOOT_UNDER_PROMISES, keepsShape, OPEN_ORDER_FORM, PRODUCT_PAGE_CSS } from "../page-skin";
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
 *  for a browser that does not know them. − n + is as wide as the button it
 *  comes from: the line, and the panel, stay as they are under the finger. */
const LARGE = `
& .lv-photo{border-radius:20px}
& .lv-name{-webkit-line-clamp:3;padding-bottom:.17em;font-weight:900;line-height:max(1.24,var(--t2-lines,0))}
& .lv-name[data-long]{--long:.8;padding-bottom:.095em;line-height:max(1.4,var(--t2-lines,0))}
& .lv-put{position:relative;inset:auto}
& .lv-add>span{display:inline}`;
/** Parked at the tile's end, the words at its start. */
const BESIDE = `${LARGE}
&{flex-direction:row-reverse}
& .lv-photo{flex:0 0 47%;aspect-ratio:auto;margin-inline-start:0}
& .lv-words{min-width:0}
& .lv-foot{padding-top:20px}`;

/** On a computer's large panels a shop's photo has its own shape: on the ground over the name, or at the panel's end. */
const PRINT = "border-radius:20px";
const OVER_NAME = keepsShape("&[data-own] .lv-photo", { drawn: PRINT, block: "end", inline: "start" });
const AT_END = keepsShape("&[data-own] .lv-photo", { drawn: PRINT, block: "center", inline: "end" });

const WALL = wallCss(".lv-wall", LIVERY_WALL, {
  phone: {
    lying: `${LARGE}
& .lv-photo{aspect-ratio:5/4;margin:18px 22px 10px}
&[data-own] .lv-photo{--photo-crop:.2;aspect-ratio:13/15;margin:0 0 18px;border-radius:0}
& .lv-words{padding:0 20px 20px}
& .lv-name{max-width:86%;text-wrap:balance;font-size:34px;font-size:calc(clamp(28px,9.2cqi,66px)*var(--long,1))}
& .lv-plate{--most:28px;--most:min(7.5cqi,28px);--coin:13px;--beside:40px}
& .lv-amount{padding-block:10px}
& .lv-add,& .lv-step{width:112px;height:56px;font-size:17px}`,
  },
  computer: {
    lying: `&{min-height:clamp(320px,28vw,430px)}${BESIDE}${AT_END}
& .lv-photo{margin-block:20px;margin-inline-end:20px}
& .lv-words{padding:28px}
& .lv-foot{flex-direction:column;align-items:flex-start}
& .lv-name{font-size:36px;font-size:calc(clamp(26px,5.6cqi,44px)*var(--long,1))}
& .lv-plate{--most:32px;--pad:14px;--coin:14px;--coin-pad:10px;--beside:calc(47cqi + 56px)}
& .lv-amount{padding-block:11px}
& .lv-add,& .lv-step{width:132px;height:52px;font-size:17px}`,
    big: `&{min-height:520px}${LARGE}${OVER_NAME}
& .lv-photo{flex:1;aspect-ratio:auto;min-height:360px;margin:24px 24px 18px}
& .lv-words{flex:none;padding:0 36px 36px}
& .lv-name{max-width:88%;text-wrap:balance;font-size:56px;font-size:calc(clamp(36px,8cqi,64px)*var(--long,1))}
& .lv-plate{--most:42px;--pad:16px;--coin:16px;--coin-pad:12px;--beside:72px}
& .lv-amount{padding-block:12px}
& .lv-add,& .lv-step{width:140px;height:60px;font-size:19px}`,
    band: `&{min-height:clamp(420px,38vw,580px)}${BESIDE}${AT_END}
& .lv-photo{margin-block:28px;margin-inline-end:28px}
& .lv-words{padding:clamp(32px,4cqi,64px)}
& .lv-name{font-size:72px;font-size:calc(clamp(44px,6cqi,92px)*var(--long,1))}
& .lv-plate{--most:54px;--pad:20px;--coin:20px;--coin-pad:16px;--beside:calc(47cqi + 2*clamp(32px,4cqi,64px))}
& .lv-amount{padding-block:16px}
& .lv-add,& .lv-step{width:164px;height:68px;font-size:21px}`,
  },
});

/** From here on the road has its wide photo, the car on one side of it and the
 *  line with the plate on the other. */
export const WIDE_ROAD = "(min-width:760px) and (orientation:landscape)";
/** What the plate and the row under it take on a computer. */
const ASK = 176;

/** The sky over the road ends above the palms, where the photo has faded in over it. */
const TALL_SKY = evenGround(".lv-shot", {
  left: "#497bc2,#4d7fc4,#5384c7,#5a8ccb,#6696d1,#74a5d9,#82b1e0,#a0c2de,#c7cdcd",
  right: "#729bd4,#779fd5,#7ea4d7,#88abd9,#96b6dd,#a5c2e4,#bad0e7,#d5dfe5,#f0e8d7",
  across: [0, 0.24, 0.49, 0.74, 0.89, 1],
  end: "60%",
});
const WIDE_SKY = evenGround(".lv-shot", {
  left: "#397dbc,#4082bd,#4a88c0,#5690c4,#6498c8,#74a4cd,#87aed0,#9ebbcf,#b9c3c3",
  right: "#96b3d2,#9db7d4,#a6bdd6,#b2c5d9,#c1cedd,#d1d9e1,#e3e3e4,#f3eae1,#ffedd3",
  across: [0, 0.27, 0.49, 0.71, 0.88, 1],
  end: "58.5%",
});

/** The car on the road, whole in every window: the photo (--pw wide, --ph high)
 *  stands on the window's floor, the line fills the sky (--tw, --th) between the
 *  header and the car, and the plate lies over the photo's lower edge. Numbers
 *  with a dot are parts of the photo. What lies on it has colours of its own. */
export const ROAD = `
.lv-scene{--head:64px;--h:clamp(400px,calc(100svh - var(--t2-over,0px) - 106px),205vw);--pw:max(112vw,calc(.5464*var(--h)));--ph:calc(var(--pw)/.5464);--tw:calc(100vw - 32px);--th:calc(var(--h) - .665*var(--pw) - var(--head))}
[data-section-type="site_header"]:has(+main>:first-child .lv-scene) [data-bare]{--bk-ink:#0a1b33;--bk-surface:#fff}
.lv-window{position:relative;height:var(--h);overflow:hidden}
.lv-shot{position:absolute;bottom:0;left:calc(50% - var(--pw)/2);width:var(--pw);height:var(--ph)}
${TALL_SKY}
.lv-shot img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.lv-lamps{opacity:0;transition:opacity .35s ease-out}
.lv-lamps.is-lit{opacity:1}
.lv-lamps img{object-fit:contain;object-position:50% 100%}
.lv-car{position:absolute;bottom:calc(.14*var(--pw));left:calc(50% - .41*var(--pw));width:calc(.81*var(--pw));height:calc(.47*var(--pw))}
.lv-say{position:absolute;top:var(--head);inset-inline:16px;height:var(--th);display:grid;align-content:center}
.lv-say h1{margin-inline-start:var(--out);font-size:clamp(34px,${FILLS_BOX},38vw);line-height:var(--lead);color:#0a1b33}
@media (min-width:1024px){.lv-scene{--head:80px}}
@media ${WIDE_ROAD}{
.lv-scene{--low:clamp(28px,5.5vh,64px);--side:24px;--h:clamp(430px,calc(100svh - var(--t2-over,0px)),75vw);--pw:100vw;--ph:75vw;--tw:calc(44vw - var(--side));--th:calc(var(--h) - var(--head) - max(.325*var(--ph),${ASK + 24}px + var(--low)))}
${WIDE_SKY}
.lv-say{inset-inline:var(--side) auto;width:var(--tw)}
.lv-say h1{font-size:clamp(28px,${FILLS_BOX},260px)}
.lv-scene .lv-ask{position:absolute;top:calc(var(--h) - ${ASK}px - var(--low));inset-inline-start:var(--side);width:min(var(--tw),720px);margin:0;padding:0}
.lv-car{left:10.4%;bottom:calc(.075*var(--ph));width:43.6%;height:calc(.31*var(--ph))}
.lv-mirror .lv-shot{scale:-1 1}
.lv-mirror .lv-car{left:46%}
}
@media ${WIDE_ROAD} and (min-width:1024px){.lv-scene{--side:max(40px,calc(50vw - 48rem + 40px))}}
`;

/** The drawings; every section that uses one carries them (see paint.tsx). */
export const LIVERY_PARTS = `${behindHeader(".lv-open")}
.lv-stripes{rotate:22deg}
.lv-stripes::before,.lv-stripes::after{content:"";position:absolute;inset-block:0;width:40%;background:var(--bk-secondary)}
.lv-stripes::before{left:0}
.lv-stripes::after{right:0}
/* A price: the amount at \`--most\`, or what leaves it inside its panel. \`--beside\` is what the panel keeps on both sides of the plate. */
.lv-plate{--most:19px;--pad:10px;--coin:10.5px;--coin-pad:6px;--beside:32px}
@media (min-width:1024px){.lv-plate{--most:25px}}
.lv-coin{padding-inline:var(--coin-pad);font-size:var(--coin)}
.lv-amount{padding:8px var(--pad);font-size:min(var(--most),calc((100cqi - var(--beside) - 5px - 2*var(--pad) - 2*var(--coin-pad) - var(--coin)*var(--unit))/var(--ems)))}
/* The band goes on under the frame: where its corner is cut round, nothing light shows between the two. */
.lv-plate{background:linear-gradient(var(--sign,var(--bk-primary)) 0 0) var(--band,left)/14.5px 100% no-repeat border-box,var(--bk-surface-alt);border:2.5px solid var(--bk-ink);border-radius:12px;box-shadow:0 6px 14px -6px rgb(0 0 0/.45)}
/* The strip runs over the car it says yes to, and over the year once nothing is left open. */
.lv-mine{--year:104px;background-size:18.5px 100%;border-radius:18px;transition:background-size .5s cubic-bezier(.2,.8,.2,1);box-shadow:inset 0 2px 0 rgb(255 255 255/.55),inset 0 -4px 0 rgb(0 0 0/.07),0 8px 10px -7px rgb(0 0 0/.6)}
/* A bar with a search of its own needs no second one beside the plate. */
@media (min-width:1024px){.lv-mine{--year:144px;background-size:22.5px 100%}[data-store-root]:has([data-bar-search]) .lv-look-up{display:none}}
/* In the page's own column it lies flat: something stands right under it there. */
[data-car-check] .lv-mine{box-shadow:inset 0 2px 0 rgb(255 255 255/.55),inset 0 -4px 0 rgb(0 0 0/.07),0 3px 8px -3px rgb(0 0 0/.3)}
.lv-mine[data-yes="car"]{--year:130px;background-size:calc(100% - var(--year) - 1px) 100%}
.lv-mine[data-yes="whole"]{background-size:100% 100%}
[data-car-check] .lv-mine:is([data-yes],[data-unsure]){box-shadow:0 3px 8px -3px rgb(0 0 0/.3)}
/* Where the list does not say, the strip only makes room for a question mark, in the second colour, and the way to the shop's chat hangs on the plate. */
.lv-mine{--strip:clamp(52px,16vw,62px)}
.lv-mine[data-unsure]{--sign:var(--bk-secondary);background-size:calc(var(--strip) + 2.5px) 100%}
.lv-mark{color:var(--bk-words-on-secondary)}
[data-car-check] .lv-mine[data-joined]{border-radius:18px 18px 0 0;box-shadow:none}
.lv-next{border:2.5px solid var(--bk-ink);border-top-width:0;border-radius:0 0 18px 18px;background:var(--bk-surface-alt);box-shadow:0 3px 8px -3px rgb(0 0 0/.3)}
.lv-next:active{background:color-mix(in srgb,var(--bk-surface-alt) 80%,var(--bk-surface))}
.lv-mine>label{transition:opacity .15s}
.lv-mine:is([data-yes],[data-unsure])>.lv-car-field,.lv-mine:is([data-yes="whole"],[data-unsure="whole"])>.lv-year-field{opacity:0}
/* Beside the add button of a small panel; on the smallest phones the years need the strip's room. */
.lv-fits{font-size:12px;font-size:clamp(10.5px,6.9cqi,12px)}
@container (max-width:165px){.lv-fits>:first-child{width:18px}.lv-fits>:last-child{padding-inline:4px}}
@container (max-width:150px){.lv-fits>[data-years]{display:none}}
@media (min-width:1024px){.lv-fits{font-size:14px}}
@container (max-width:250px){${foldsOver({ steps: ".lv-step", row: ".lv-wall>*", under: ".lv-fits", count: "44px", width: "108px", at: "top:0;inset-inline-start:0" })}}
.lv-every{border-radius:16px;background-size:20px 100%}
/* A car's name as large as its field has room for. */
.lv-fitted{font-size:clamp(17px,calc(100cqi/(var(--ems)*var(--bk-display-wide,1.15))),26px)}
.lv-said{font-size:clamp(17px,calc((100cqi - 2px)/(var(--ems)*var(--bk-display-wide,1.15))),30px)}
@media (min-width:1024px){.lv-mine{--strip:76px}.lv-mine[data-yes="car"]{--year:160px}.lv-fitted{font-size:clamp(20px,calc(100cqi/(var(--ems)*var(--bk-display-wide,1.15))),34px)}.lv-said{font-size:clamp(20px,calc((100cqi - 2px)/(var(--ems)*var(--bk-display-wide,1.15))),40px)}}
.lv-tick path{stroke-dasharray:1}
[data-answered] .lv-names,[data-answered] .lv-one-car{display:none}
[data-answered] .lv-else{display:inline}
.lv-whose{line-height:max(1.22,var(--t2-lead,0));font-size:clamp(28px,calc(100cqi/(var(--ems)*max(1.2,var(--bk-display-wide,1.2)))),48px)}
@media (min-width:1024px){.lv-whose{font-size:clamp(44px,calc(100cqi/(var(--ems)*max(1.2,var(--bk-display-wide,1.2)))),84px)}}
.lv-count{background:var(--bk-on-primary);color:var(--bk-primary)}
.lv-peek>*{box-shadow:0 0 0 2px var(--bk-primary)}
.lv-peek>*+*{margin-inline-start:-9px}
@media (max-width:389px){.lv-peek>:nth-child(3){display:none}}
@media (max-width:339px){.lv-peek>:nth-child(2){display:none}}
/* A shelf whose parts all fit stands empty: they are the wall under the plate. Only its way to the rest of the shop stays. */
[data-section-type="product_grid"]:has(.lv-wall:empty) .lv-head,[data-section-type="product_grid"]:has(.lv-wall:empty):not(:has([data-i18n-field="see_all_label_i18n"])){display:none}
.lv-sky::before{content:"";position:absolute;inset:0 0 -7rem;background:linear-gradient(to bottom,var(--bk-surface) calc(100% - 13rem),color-mix(in srgb,var(--bk-surface) 84%,transparent) calc(100% - 10.5rem),color-mix(in srgb,var(--bk-surface) 48%,transparent) calc(100% - 7rem),color-mix(in srgb,var(--bk-surface) 15%,transparent) calc(100% - 3.5rem),transparent)}
/* A category's sign hangs on a beam over the road, from one edge of the window to the other. */
.lv-gantry{--letters:clamp(52px,15vw,84px);--most:168px}
.lv-gantry h1{--tw:94cqw;--th:var(--most);font-size:min(var(--letters),${FILLS_BOX})}
[data-section-type=product_grid]:has(.lv-gantry)>section{padding-top:20px;background-image:linear-gradient(color-mix(in srgb,var(--bk-ink) 70%,var(--bk-surface)) 0 0);background-size:100% 14px;background-position:0 58px;background-repeat:no-repeat}
@media (min-width:1024px){
.lv-gantry{--letters:clamp(88px,8.6vw,140px);--most:236px}
.lv-hangs{width:min(100%,calc(var(--ems)*max(1.2,var(--bk-display-wide,1.2))*var(--letters) + 96px + 48px + 2*63px))}
[data-section-type=product_grid]:has(.lv-gantry)>section{padding-top:36px;background-size:100% 22px;background-position:0 104px}
}
.lv-road{background:var(--bk-ink);clip-path:polygon(0 0,100% 0,100% 100%,0 100%)}
.lv-dash{background:repeating-linear-gradient(90deg,var(--bk-surface-alt) 0 46px,transparent 46px 92px)}
${UNFOLD}
@keyframes lv-in{from{transform:translateX(var(--from,60%));opacity:0}}
@keyframes lv-drive{from{transform:translateX(0)}to{transform:translateX(92px)}}
@keyframes lv-zoom{from{transform:scale(1.14)}}
@keyframes lv-yes{from{opacity:0;transform:translateX(var(--from,14px))}}
@keyframes lv-pop{from{opacity:0;transform:scale(.5)}}
@keyframes lv-late{from{opacity:0}}
@keyframes lv-tick{from{stroke-dashoffset:1}}
@keyframes lv-hangs{from{transform:translateY(-20px)}}
@keyframes lv-points{35%{transform:translateY(9px)}60%{transform:none}80%{transform:translateY(5px)}}
@media (prefers-reduced-motion:no-preference){
.lv-fits{animation:lv-pop .32s cubic-bezier(.3,1.6,.5,1) both}
.lv-peek>*{animation:lv-pop .32s cubic-bezier(.3,1.6,.5,1) both}
.lv-peek>:nth-child(2){animation-delay:60ms}
.lv-peek>:nth-child(3){animation-delay:.12s}
[data-car-found] .lv-wall>:nth-child(-n+3){--from:-24%;animation:lv-in .8s cubic-bezier(.16,.9,.25,1) both}
[data-car-found] .lv-wall>:nth-child(2){animation-delay:60ms}
[data-car-found] .lv-wall>:nth-child(3){animation-delay:.12s}
.lv-lid>span{animation:lv-yes .35s .12s cubic-bezier(.2,.8,.2,1) both}
/* The year crosses over from its own field only once the strip is there. */
.lv-lid .lv-late{animation:lv-late .25s .28s both}
.lv-said{transition:font-size .3s}
.lv-lid .lv-tick path{animation:lv-tick .38s .3s ease-out both}
.lv-hangs{animation:lv-hangs .55s cubic-bezier(.2,.9,.25,1.15) both}
.lv-points{animation:lv-points 1.2s .5s ease-in-out}
.lv-in{animation:lv-in .8s cubic-bezier(.16,.9,.25,1) both}
.lv-zoom{transform-origin:50% 75%;animation:lv-zoom 1.6s cubic-bezier(.16,.9,.25,1) both}
.lv-drive{animation:lv-drive 1.4s linear infinite}
@supports (animation-timeline:view()){
.lv-wall>:nth-child(n+3) .lv-drives{animation:lv-in linear both;animation-timeline:view(block);animation-range:entry 0% entry 75%}
}}
${WALL}${moreTileCss(".lv-wall", { ground: "var(--bk-primary)", ink: "var(--bk-on-primary)", number: "var(--bk-on-primary)", pill: "var(--bk-surface-alt)", pillInk: "var(--bk-ink)", corner: "26px", pillCorner: "10px" })}`;

/** The rest of the page, only in a store that wears this look. */
export const LIVERY_CSS = `
[data-store-root]{--t2-name:clamp(36px,11vw,68px);--t2-own:1.16;--bk-letter:var(--bk-primary);--bk-letter-weight:900;--t2-letter-ground:color-mix(in srgb,var(--bk-surface) 72%,var(--bk-surface-alt));--t2-corner:16px;--t2-button:16px;--t2-pick:12px;--t2-card:16px;--t2-tile:var(--bk-surface-alt);--t2-edge:var(--bk-ink);--t2-picked:var(--bk-primary);--t2-picked-edge:var(--bk-ink);--t2-on-picked:var(--bk-on-primary);--t2-stage:28px;--t2-thumb:14px;--t2-bar:80px;--t2-gap:20px}
${FOOT_UNDER_PROMISES}
[data-store-root]{background:var(--bk-surface)}
[data-pdp-info-plain] h1{line-height:max(1.03em + 6px,1em*var(--t2-lead,0));font-weight:900}
[data-pdp-info-plain]>div>bdi{font-size:clamp(28px,7.5vw,42px);line-height:max(36px,1.15em);font-weight:900}
[data-section-type="product_facts"] h2{font-weight:800}
${PRODUCT_PAGE_CSS}
${OPEN_ORDER_FORM}
`;
