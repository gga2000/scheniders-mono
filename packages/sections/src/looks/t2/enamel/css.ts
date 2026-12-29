// Enamel's page-wide skin: the awning edge, the checkered floor and the
// enamel plate, the three things this shop is made of.

import { FILLS_BOX } from "../kit";
import { ARABIC, BOLD_AT_MOST, CUT_OUT, FOOT_UNDER_PROMISES, keepsShape, PHOTO_FROM_THE_EDGE, PRODUCT_PAGE_CSS, STAGE_CROP, STAGE_PHOTO } from "../page-skin";
import { evenWallCss, moreTileCss, ON_PHONE } from "../wall";

/** The photos the kitchen is made of: a shop with products of its own keeps them. */
const PHOTOS = "/example-products/looks/t2_enamel";

/** An oak shelf so many pixels thick, and what it leaves in the shade under it.
 *  The strip of wood is fitted a whole number of times, so shelves that stand
 *  side by side read as one. */
const SHADE = 16;
const shelf = (thick: number) =>
  `height:${thick + SHADE}px;background:url(${PHOTOS}/shelf.webp) 0 0/auto ${thick}px round no-repeat,linear-gradient(rgb(40 20 5/.26),rgb(40 20 5/.08) 45%,transparent) 0 ${thick}px/100% ${SHADE}px no-repeat`;

/** The kitchen's floor in the shop's own colour, in the shade where it begins:
 *  what is too heavy for a shelf stands on it. */
const FLOOR_HIGH = 54;
const FLOOR =
  "linear-gradient(rgb(40 20 5/.34),rgb(40 20 5/.05) 40%,transparent 70%),repeating-conic-gradient(color-mix(in srgb,var(--bk-primary) 74%,var(--bk-surface)) 0 25%,color-mix(in srgb,var(--bk-primary) 14%,var(--bk-surface)) 0 50%) 50% 0/56px 36px";

/** The light on an enamel plate: the page's own colour, a touch lighter in the
 *  upper part, on a cream page as on a dark one. */
const GLOSS =
  "background:var(--bk-surface);background:linear-gradient(168deg,oklab(from var(--bk-surface) calc(l + .025) calc(a*.5) calc(b*.5)) 0 42%,var(--bk-surface) 60%)";

/** The string the tag hangs by: once round the handle, both ends down to the tag. */
const STRING = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 34" fill="none" stroke-width="1.7"><path stroke="#1c0503" stroke-opacity=".5" transform="translate(-1 1.3)" d="M14 33C8 24 3.5 15 6.5 9.5 9 5 19 5 21.5 9.5 24.5 15 20 24 14 33Z"/><path stroke="#f4e4c8" d="M14 33C8 24 3.5 15 6.5 9.5 9 5 19 5 21.5 9.5 24.5 15 20 24 14 33Z"/></svg>',
)}") 0 0/100% 100% no-repeat`;

/** A window wider than it is tall takes the wide photo of the kitchen. */
export const WIDE_KITCHEN = "(min-width:760px) and (orientation:landscape)";
/** The opening's own kitchen. The photo always shows the whole fridge, door
 *  open or shut: --h is the window's height, --pw and --ph the photo's. On a
 *  phone the sign hangs over the fridge, in what the photo leaves free there
 *  (--free); on a computer on the empty wall beside it (--wall, up to the open
 *  door). A sign is a plate with a line on either side: the second one shows
 *  when the fridge is open. The kitchen is the same in every shop, so what
 *  lies straight on the photo has colours of its own. */
export const KITCHEN = `
.en-open{--head:68px;--below:44px;--h:clamp(340px,100svh - var(--head) - var(--t2-over,0px) - var(--below),205vw);--ph:max(var(--h),133.34vw);--pw:calc(.75*var(--ph));--free:max(100px,var(--h) - .785*var(--ph));--px:clamp(24px,7vw,60px);--py:clamp(8px,2.4vw,16px);--rope:calc(20px + .05*var(--free));--tw:calc(100vw - 28px - 2*var(--px));--th:calc(var(--free) - var(--rope) - 2*var(--py) - 6px)}
.en-window{position:relative;height:var(--h);overflow:hidden;isolation:isolate;background:#9fb18f}
.en-photo{position:absolute;left:0;bottom:0;width:var(--pw);height:var(--ph)}
.en-photo>picture>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.en-fridge{position:absolute;inset:0}
.en-way{position:absolute;left:0;top:17.6%;width:60.2%;height:80.6%;pointer-events:none}
canvas.en-way{opacity:0}
.en-full{opacity:0}
[data-open] .en-full{opacity:1;transition:opacity .25s}
.en-reach{position:absolute;inset:0;pointer-events:none}
.en-pull{position:absolute;left:22%;top:21%;width:39%;height:76%;padding:0;border:0;background:none;touch-action:pan-y;cursor:grab;-webkit-tap-highlight-color:transparent;pointer-events:auto}
.en-pull:active{cursor:grabbing}
.en-pull:focus-visible{outline:3px solid #fff;outline-offset:4px;border-radius:24px}
[data-open] .en-pull{left:5%;width:56%}
/* The tag hangs from the handle by its middle, and further along where the screen ends sooner (--end: how far that is from the handle). */
.en-tag{--end:calc(100vw - 10px - .544*var(--pw));position:absolute;left:54.4%;top:63.8%;white-space:nowrap;cursor:pointer;touch-action:pan-y;-webkit-tap-highlight-color:transparent;pointer-events:auto;padding:.55em 1.12em .7em;border-radius:99px;background:#fffaf0;color:#33150f;font-family:var(--bk-font-body);font-size:clamp(13.5px,.0305*var(--pw),16px);font-weight:700;line-height:1.5;box-shadow:0 3px 4px rgb(30 10 5/.3),0 10px 18px rgb(30 10 5/.28);translate:min(-50%,calc(var(--end) - 100%)) 0;transform-origin:max(50%,calc(100% - var(--end))) -22px;transition:opacity .25s,scale .25s}
.en-tag::before{content:"";position:absolute;left:max(50%,calc(100% - var(--end)));bottom:calc(100% - 4px);width:28px;height:34px;margin-left:-14px;background:${STRING}}
.en-tag[data-gone]{opacity:0;scale:.9;pointer-events:none}
.en-plane{position:absolute;left:0;top:17.6%;width:60.2%;height:80.6%;container-type:size}
.en-front{position:absolute;left:0;top:0;width:45.3cqw;height:100%;transform-origin:0 48%}
.en-snap{position:absolute;left:var(--x);top:var(--y);width:30cqw;rotate:var(--tilt);transform-origin:50% 0;pointer-events:auto}
.en-snap:nth-child(1){--x:4.5cqw;--y:20cqw;--tilt:-3.5deg;--nth:0}
.en-snap:nth-child(2){--x:4cqw;--y:116cqw;--tilt:3deg;--nth:50%}
.en-snap>a{display:block;position:relative;padding:1.5cqw 1.5cqw 0;border-radius:1px;background:linear-gradient(172deg,#fffdf6 60%,#efe4d3);color:#33150f;box-shadow:-1px 1px 1px rgb(30 4 4/.5),-3px 5px 7px rgb(30 4 4/.42);touch-action:pan-y;-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none}
.en-snap>a::after{content:"";position:absolute;left:50%;top:-2.2cqw;width:5.6cqw;aspect-ratio:1;margin-left:-2.8cqw;border-radius:50%;background:url(${PHOTOS}/magnets.webp) var(--nth) 0/300% 100%;box-shadow:-1px 2px 2px rgb(40 10 5/.55),-2px 3px 5px rgb(40 10 5/.3)}
.en-shot{position:relative;display:block;aspect-ratio:1;overflow:hidden;background:#dfe3cf}
.en-snap:nth-child(2) .en-shot{background:#f1dcbd}
.en-tab{display:block;padding:.6cqw 0 .9cqw;text-align:center;white-space:nowrap;font-family:var(--bk-font-display);font-weight:700;font-size:min(5.4cqw,calc(26cqw/(var(--ems)*var(--bk-display-wide,.9))));line-height:1.3;font-variant-numeric:tabular-nums}
.en-tab small{font-family:var(--bk-font-body);font-size:.6em;font-weight:500}
.en-hang{position:absolute;left:0;top:0;width:100%;height:var(--free);display:grid;justify-items:center;align-items:start;padding-top:var(--rope);pointer-events:none}
.en-sign{position:relative;max-width:calc(100vw - 28px);perspective:1400px;transform-origin:50% -60px}
.en-sign::before,.en-sign::after{content:"";position:absolute;z-index:-1;bottom:calc(100% - 8px);width:3px;height:100vh;background:linear-gradient(90deg,#4a2f22,#8b6a51 45%,#3b241a);box-shadow:-9px 6px 5px rgb(24 32 14/.22)}
.en-sign::before{left:18%}
.en-sign::after{right:18%}
.en-turn{display:grid;transform-style:preserve-3d;transition:transform .9s cubic-bezier(.3,.8,.25,1)}
.en-face{--fall:-12px;grid-area:1/1;display:grid;place-content:center;justify-items:center;padding:var(--py) var(--px);text-align:center;backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:calc(var(--th)*.62);box-shadow:inset 0 0 0 2.5px var(--bk-primary),inset 0 0 0 5px var(--bk-surface),inset 0 0 0 6.5px var(--bk-primary),0 1px 2px rgb(24 32 14/.35),var(--fall) 16px 22px rgb(24 32 14/.36)}
.en-face+.en-face{--fall:12px;transform:rotateY(180deg)}
[data-open] .en-turn:has(.en-face+.en-face){transform:rotateY(180deg)}
[data-preview] .en-hang{pointer-events:auto}
.en-line{max-width:var(--tw);font-size:clamp(24px,${FILLS_BOX},220px);line-height:var(--lead);padding-bottom:.06em}
.en-face .en-more{display:none}
.en-go{position:absolute;left:50%;top:calc(var(--h) + var(--below) - 72px);translate:-50% 0}
.en-under{padding-top:calc(72px - var(--below) + 20px)}
@media (max-height:620px) and (max-width:759px){.en-open{--below:0px}.en-snap+.en-snap{display:none}}
@media (min-width:1024px){.en-open{--head:96px}}
@media ${WIDE_KITCHEN}{
.en-open{--below:0px;--free-h:calc(100svh - var(--head) - var(--t2-over,0px));--h:clamp(340px,max(min(var(--free-h),560px),var(--free-h) - 104px),1400px);--pw:max(100vw,2.3333*var(--h));--ph:calc(var(--pw)/2.3333);--wall:calc(100vw - .3013*var(--pw));--px:clamp(40px,5vw,96px);--py:clamp(14px,3.4svh,40px);--rope:20px;--tw:calc(min(.86*var(--wall),1180px) - 2*var(--px));--th:calc(.4*var(--h))}
.en-photo{left:auto;right:0}
.en-fridge{left:67.857%}
.en-way{--e:var(--edge);clip-path:polygon(evenodd,36% 0,100% 0,100% 100%,var(--e) 100%,var(--e) 60.7%,calc(var(--e) - 3.5*var(--bar)) 60.4%,calc(var(--e) - 3.85*var(--bar)) 59.9%,calc(var(--e) - 4.2*var(--bar)) 57.4%,calc(var(--e) - 4.55*var(--bar)) 54%,calc(var(--e) - 4.8*var(--bar)) 50.4%,calc(var(--e) - 4.85*var(--bar)) 46.7%,calc(var(--e) - 4.7*var(--bar)) 43%,calc(var(--e) - 4.4*var(--bar)) 39.7%,calc(var(--e) - 3.85*var(--bar)) 36.9%,calc(var(--e) - 3.1*var(--bar)) 35.1%,calc(var(--e) - 2.2*var(--bar)) 34%,var(--e) 33.9%,var(--e) 38.3%,calc(var(--e) - 2.4*var(--bar)) 38.5%,calc(var(--e) - 2.1*var(--bar)) 56.2%,var(--e) 56.4%,var(--e) 33.9%,var(--e) 8%,calc(var(--e) + 1.5%) 5.5%,calc(var(--e) + 6%) 4%,36% 4%);--floor:linear-gradient(#000 0 0) 0 0/100% 96% no-repeat,linear-gradient(90deg,transparent var(--e),#000 calc(var(--e) + 16%)) 0 100%/100% 4.1% no-repeat;-webkit-mask:var(--floor);mask:var(--floor)}
.en-hang{width:var(--wall);height:calc(.76*var(--h));align-items:center}
.en-sign{max-width:none;transform-origin:50% -20svh}
.en-face .en-more{display:block;max-width:34ch;margin-top:.5em;font-size:clamp(16px,1.35vw,21px);line-height:1.6}
.en-tag{--end:100vw;font-size:16px}
.en-go{left:calc(.5*var(--wall));top:calc(.8*var(--h));translate:-50% -50%}
.en-under{padding-top:26px}
.en-under>.en-more{display:none}
}
@media (prefers-reduced-motion:no-preference){
.en-sign{animation:en-hung 1.6s cubic-bezier(.3,.7,.3,1) .1s both}
[data-open] .en-sign{animation:en-gust 1.5s cubic-bezier(.3,.7,.3,1) both}
.en-tag{animation:en-tag 1.7s cubic-bezier(.3,.7,.3,1) .9s both}
}
@media (prefers-reduced-motion:reduce){.en-turn{transition:none}}
@keyframes en-hung{0%{transform:rotate(-3.2deg)}35%{transform:rotate(1.9deg)}65%{transform:rotate(-.9deg)}}
@keyframes en-gust{0%{transform:none}18%{transform:rotate(2.4deg)}46%{transform:rotate(-1.4deg)}74%{transform:rotate(.6deg)}}
@keyframes en-tag{0%{transform:rotate(-14deg)}30%{transform:rotate(10deg)}60%{transform:rotate(-5deg)}82%{transform:rotate(2deg)}}
`;

/** A shop's photo as a print that stands on the shelf. */
const PRINT = "border-radius:8px;background-color:color-mix(in srgb,var(--bk-surface) 45%,#fff);box-shadow:0 0 0 1px rgb(40 20 5/.1),0 3px 5px rgb(40 20 5/.34)";
/** The first of the products that tower over a shelf (room.tsx). */
const FIRST_TOWER = ".en-tower:not(.en-tower~.en-tower)";
const TOWER = `.en-cupboards>${FIRST_TOWER}`;
/** The last product has a phone's whole shelf to itself when the others stand
 *  there two by two: in an odd number of them, or with a tower, which has a row
 *  of its own, in an even one. When the tower is the last, it is the one before. */
const ALONE = `.en-cupboards>:is(${[
  ":last-child:nth-child(odd):not(.en-tower,.en-tower~*)",
  ".en-tower~:last-child:nth-child(even)",
  ":nth-last-child(2):nth-child(odd):not(.en-tower,.en-tower~*):has(+.en-tower)",
].join()})`;
/** What is too heavy for a shelf, ours cut out of its photo (`data-floor`), stands
 *  on the floor like the tower. */
const HEAVY = "[data-floor]";
const LIGHT = ":not([data-floor])";
/** Two that share a phone's row, by what the first and the second of them are. A
 *  row begins with an odd one, after the tower with an even one; the tower may
 *  stand between the two. */
const inOneRow = (first: string, second: string) => {
  const begins = `.en-cupboards>:is(:nth-child(odd):not(.en-tower,.en-tower~*),.en-tower~:nth-child(even))${first}`;
  const next = [`+${second}:not(${FIRST_TOWER})`, `+${FIRST_TOWER}+${second}`];
  return { first: next.map((it) => `${begins}:has(${it})`), second: next.map((it) => begins + it) };
};
const [BOTH, HEAVY_LIGHT, LIGHT_HEAVY] = [inOneRow(HEAVY, HEAVY), inOneRow(HEAVY, LIGHT), inOneRow(LIGHT, HEAVY)];
const under = (cards: readonly string[], place = "") => cards.map((card) => `${card}>${place}.en-shelf`).join();
/** The light one of such a row. */
const LIGHT_ONE = [...HEAVY_LIGHT.second, ...LIGHT_HEAVY.first];
/** Their floor is one piece from edge to edge: that of one of them, twice as wide
 *  as its half. What is light stands beside it on a small shelf on the wall, high
 *  enough to see the wall under it; a print, as tall as its place, on a board. */
const ON_THE_FLOOR = `
@supports selector(:has(a)){
.en-cupboards>${HEAVY}>.en-shelf{margin-block:-24px 0;height:${FLOOR_HIGH}px;background:${FLOOR}}
${under([...BOTH.first, ...HEAVY_LIGHT.first, ...LIGHT_HEAVY.second])}{width:200%}
${under(LIGHT_HEAVY.second)}{margin-inline-start:-100%}
${under(BOTH.second)}{visibility:hidden}
${under(LIGHT_ONE)}{z-index:1;margin-inline:var(--side,11%);border-radius:3px}
${LIGHT_ONE.map((card) => `${card}>.en-inside:not(.en-print)`).join()},${under(LIGHT_ONE, ".en-inside:not(.en-print)+")}{translate:0 -54px}
.en-print~.en-shelf{--side:3%}
}
`;
/** A tower on a phone: it stands on the kitchen's floor and is as tall as two
 *  shelves, with its height drawn beside it and its words, larger, next to
 *  that. A photo with a ground of its own stands on a shelf, as a large print. */
const TOWER_CSS = `
${TOWER}{grid-column:1/-1;display:grid;grid-template:"photo ." 1fr "photo price" auto "photo words" auto "photo ." 1fr "floor floor" auto/47% 1fr;padding-bottom:30px}
${TOWER}>.en-inside{grid-area:photo;aspect-ratio:auto;height:min(96vw,430px);margin-inline:14px 22px}
${TOWER}>.en-shelf{grid-area:floor}
${TOWER}>.en-label{grid-area:price;justify-self:start;margin:0;padding:.35em .9em;font-size:min(28px,calc((46vw - 28px)/(var(--ems)*var(--bk-display-wide,.9) + 1.8)))}
${TOWER}>.en-label~div{grid-area:words;align-items:start;padding:14px 0 0;padding-inline-start:20px;text-align:-webkit-match-parent;text-align:match-parent}
${TOWER} h3{-webkit-line-clamp:5;font-family:var(--bk-font-display);font-size:27px;font-weight:700;line-height:1.35}
${TOWER}[data-long] h3{font-size:21px;line-height:1.45}
${TOWER}:has(>.en-print){grid-template:"photo ." 1fr "photo price" auto "photo words" auto "floor floor" auto/54% 1fr}
${TOWER}>.en-print{align-self:end;height:min(57vw,240px);margin-inline:14px 12px;background:none;box-shadow:none}
${TOWER}>.en-print~.en-label{margin-inline-start:-4px}
${TOWER}>.en-print~.en-label~div{padding:10px 0 24px;padding-inline:12px 14px}
${keepsShape(`${TOWER}>.en-print`, { drawn: PRINT, block: "end" })}
${TOWER}>:not(.en-print)~.en-shelf{margin-block:-24px 0;height:${FLOOR_HIGH}px;background:${FLOOR}}
${TOWER}>:not(.en-print) .en-height{display:grid;place-items:center;position:absolute;inset-block:1% 4%;inset-inline-end:-22px;width:20px;background:linear-gradient(currentcolor 0 0) 50% 0/9px 1.5px no-repeat,linear-gradient(currentcolor 0 0) 50% 100%/9px 1.5px no-repeat,linear-gradient(currentcolor 0 0) 50% 0/1.5px calc(50% - 34px) no-repeat,linear-gradient(currentcolor 0 0) 50% 100%/1.5px calc(50% - 34px) no-repeat;color:var(--bk-primary-text)}
${TOWER} .en-height>span{writing-mode:vertical-rl;rotate:180deg;white-space:nowrap;line-height:1}
`;

/** The shelves of a row are one shelf, however high the things on it: every
 *  product shares the row's four lines (what stands there, the shelf, its
 *  price, its words), and small things stand under a lower shelf. A cut-out's
 *  place is as high as it is drawn (`--drawn`, grid.tsx), on a phone, where two
 *  stand side by side, a little higher. */
const ON_ONE_LINE = `
@supports (grid-template-rows:subgrid){
.en-cupboards>*{grid-row:span 4}
.en-cupboards>article{display:grid;grid-template:subgrid/minmax(0,1fr)}
.en-cupboards>article>.en-inside{place-self:end stretch}
.en-cupboards .en-sized{aspect-ratio:calc(1/var(--drawn))}
${ON_PHONE}{
.en-cupboards>:not(:only-child)>.en-sized{aspect-ratio:calc(1/(var(--drawn)*1.2))}
}}`;

/** The drawings; every section that uses one carries them (see paint.tsx). */
export const ENAMEL_PARTS = `
.en-awning{height:20px;background:linear-gradient(90deg,var(--bk-primary) 50%,var(--bk-surface) 0) 0 0/64px 4px round no-repeat,radial-gradient(ellipse 25% 16px at 25% 3px,var(--bk-primary) 97%,transparent) 0 0/64px 40px round no-repeat,radial-gradient(ellipse 25% 16px at 75% 3px,var(--bk-surface) 97%,transparent) 0 0/64px 40px round no-repeat;filter:drop-shadow(0 3px 3px rgb(0 0 0/.2))}
.en-floor{background:repeating-conic-gradient(var(--bk-primary) 0 25%,var(--bk-surface) 0 50%) 0 -2px/44px 44px}
.en-plate{${GLOSS};border-radius:999px;box-shadow:inset 0 0 0 2.5px var(--bk-primary),inset 0 0 0 5px var(--bk-surface),inset 0 0 0 6.5px var(--bk-primary),0 2px 5px rgb(0 0 0/.2)}
.en-label{${GLOSS};border-radius:999px;box-shadow:inset 0 0 0 3px var(--bk-surface),inset 0 0 0 4.5px var(--bk-primary),0 0 0 .5px rgb(40 20 5/.25),0 2px 4px rgb(40 20 5/.32)}
.en-shelf{position:relative;margin-block:-10px -${SHADE}px;${shelf(22)}}
@media (min-width:1024px){.en-shelf{margin-top:-15px;${shelf(30)}}}
.en-print{overflow:hidden;${PRINT}}
.en-print:has([data-photo-frame]){background:none;box-shadow:none}
${keepsShape(".en-print", { drawn: PRINT, block: "end", crop: 0.12 })}
.en-panel{position:relative;overflow:hidden;border-radius:6px;background:var(--bk-surface);--rim:clamp(2px,calc(var(--cm,4px)*.9),3.5px)}
.en-panel::after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 var(--rim) var(--bk-primary),inset 0 0 0 calc(var(--rim) + 1.5px) var(--bk-surface);pointer-events:none}
.en-panel:has([data-piece-photo=cut]){overflow:visible;background:none;filter:drop-shadow(-3px 3px 3px rgb(30 15 5/.35))}
.en-panel:has([data-piece-photo=cut])::after{content:none}
@keyframes en-swing{0%{transform:rotate(-7deg)}35%{transform:rotate(4deg)}65%{transform:rotate(-2deg)}}
@keyframes en-stand{from{opacity:0;transform:translateY(18px)}}
@media (prefers-reduced-motion:no-preference){
.en-swing{transform-origin:50% -60px;animation:en-swing 1.5s cubic-bezier(.3,.7,.3,1) .15s both}
@supports (animation-timeline:view()){
.en-stand{animation:en-stand linear both;animation-timeline:view(block);animation-range:entry 0% entry 70%}
}}
${evenWallCss(".en-cupboards")}
${ON_ONE_LINE}
${ON_PHONE}{
${ALONE}{grid-column:1/-1}
${ON_THE_FLOOR}
${TOWER_CSS}
${ALONE}:not(:first-child) .en-inside{aspect-ratio:3/2}
${ALONE}:not(:first-child)>.en-sized{aspect-ratio:calc(1.36/var(--drawn))}
${ALONE}:not(:first-child) .en-print:has([data-photo-frame]){background:none;box-shadow:none}
${keepsShape(`${ALONE}:not(:first-child) .en-print`, { drawn: PRINT, block: "end" })}
}
${moreTileCss(".en-cupboards", { ground: "none", ink: "var(--bk-ink)", number: "var(--bk-primary-text)", pill: "var(--bk-primary)", pillInk: "var(--bk-on-primary)", corner: "0", pillCorner: "99px" })}`;

/** The photo kitchen of the drawings to scale (room.tsx), `--cm` pixels to the
 *  centimetre: a tile is 10 cm, the cupboards stand 90 cm high. The sun falls in
 *  through a window, `--sill` cm over the foot of the wall, and lights the tiles
 *  up without covering them. */
export const ROOM = `
.en-kitchen{--cm:min(calc(100vw/var(--seen,190)),2.3px)}
@media (min-width:1024px){.en-kitchen{--cm:clamp(2.3px,calc(100vw/var(--fit,430)),3.3px)}}
.en-tiles{position:relative;color:#2b130d;background:url(${PHOTOS}/sun.webp) var(--sun,58%) calc(100% - var(--cm)*var(--sill,97))/calc(var(--cm)*95) auto no-repeat,linear-gradient(200deg,rgb(255 246 220/.2),rgb(255 246 220/0) 45%,rgb(38 42 16/.16)),url(${PHOTOS}/wall.webp) 50% 100%/calc(var(--cm)*80) #a3b08f;background-blend-mode:soft-light,normal,normal}
.en-tiles::before{content:"";position:absolute;inset:auto 0 0;height:calc(var(--cm)*var(--skirting,9));background:linear-gradient(#fbf4e8,#eadfcd 12% 84%,#c4b49d)}
[data-section-type=product_grid]:has(.en-room){overflow-x:clip}
[data-section-type=product_grid]:has(.en-room)>section{padding-top:0}
.en-roped{position:relative;transform-origin:50% -60px;box-shadow:inset 0 0 0 2.5px var(--bk-primary),inset 0 0 0 5px var(--bk-surface),inset 0 0 0 6.5px var(--bk-primary),0 1px 2px rgb(24 32 14/.35),-8px 12px 18px rgb(24 32 14/.34)}
.en-roped::before,.en-roped::after{content:"";position:absolute;z-index:-1;bottom:calc(100% - 8px);width:3px;height:180px;background:linear-gradient(90deg,#4a2f22,#8b6a51 45%,#3b241a);box-shadow:-7px 5px 4px rgb(24 32 14/.2)}
.en-roped::before{left:18%}
.en-roped::after{right:18%}
.en-ground{height:46px;background:linear-gradient(rgb(52 22 10/.55),rgb(52 22 10/.1) 30%,transparent 64%),repeating-conic-gradient(#b77f66 0 25%,#ecd9c0 0 50%) 50% 0/calc(var(--cm)*20) calc(var(--cm)*9)}
@media (min-width:1024px){.en-ground{height:76px}}
.en-units{position:relative;height:calc(var(--cm)*90);filter:drop-shadow(-4px 0 6px rgb(34 36 14/.4))}
.en-units::before,.en-units::after{content:"";position:absolute;top:0;bottom:0;background:url(${PHOTOS}/units.webp) 0 0/auto 100% no-repeat}
.en-units::before{left:0;right:calc(var(--cm)*4.2)}
.en-units::after{right:0;width:calc(var(--cm)*4.25);background-position:100% 0}
.en-fit{--floor:46px;position:relative;overflow:hidden;height:calc(var(--view)*var(--cm) + var(--floor))}
.en-fit>.en-tiles{position:absolute;inset:0 0 var(--floor)}
.en-fit>.en-ground{position:absolute;inset:auto 0 0;height:var(--floor)}
@keyframes en-put{from{transform:translateY(-20px)}}
.en-run,.en-shade{position:absolute;bottom:var(--floor);height:calc(var(--cm)*90);transition:transform .45s cubic-bezier(.25,.8,.3,1),width .45s cubic-bezier(.25,.8,.3,1)}
.en-run{pointer-events:none;width:calc(var(--cm)*255.5);background:url(${PHOTOS}/units.webp) 0 0/100% 100%;filter:drop-shadow(-4px 0 6px rgb(34 36 14/.4))}
.en-run[data-side=left]{right:50%;transform:translateX(calc(var(--gap)*var(--cm)/-2))}
.en-run[data-side=right]{left:50%;transform:translateX(calc(var(--gap)*var(--cm)/2))}
.en-shade{left:50%;width:calc(var(--gap)*var(--cm));transform:translateX(-50%);background:linear-gradient(90deg,rgb(24 26 10/.5),transparent 24% 78%,rgb(24 26 10/.38));-webkit-mask-image:linear-gradient(transparent,#000 26%);mask-image:linear-gradient(transparent,#000 26%)}
.en-tape{position:absolute;left:50%;height:14px;transform:translateX(-50%);border-radius:3px;background:repeating-linear-gradient(90deg,#33150f 0 1.5px,transparent 0 calc(var(--cm)*5)) 0 0/100% 45% no-repeat,linear-gradient(#fff6e2,#f0d9ad);box-shadow:0 2px 3px rgb(30 10 5/.4);transition:width .45s cubic-bezier(.25,.8,.3,1)}
@media (min-width:1024px){.en-fit{--floor:76px}.en-tape{height:20px}}
@media (prefers-reduced-motion:reduce){.en-run,.en-shade,.en-tape{transition:none}}
.en-range{appearance:none;background:none}
.en-range::-webkit-slider-runnable-track{height:14px;border-radius:99px;box-shadow:inset 0 0 0 2px var(--bk-primary);background:linear-gradient(to var(--to),var(--bk-primary) var(--at),var(--bk-surface) var(--at))}
.en-range::-moz-range-track{height:14px;border-radius:99px;box-shadow:inset 0 0 0 2px var(--bk-primary);background:linear-gradient(to var(--to),var(--bk-primary) var(--at),var(--bk-surface) var(--at))}
.en-range::-webkit-slider-thumb{appearance:none;width:44px;height:44px;margin-top:-15px;border:0;border-radius:50%;background:linear-gradient(var(--bk-primary),var(--bk-primary)) 50% 7px/3px 13px no-repeat,radial-gradient(circle at 40% 30%,white,var(--bk-surface) 60%);box-shadow:inset 0 0 0 2.5px var(--bk-primary),0 3px 7px rgb(0 0 0/.28)}
.en-range::-moz-range-thumb{width:44px;height:44px;border:0;border-radius:50%;background:linear-gradient(var(--bk-primary),var(--bk-primary)) 50% 7px/3px 13px no-repeat,radial-gradient(circle at 40% 30%,white,var(--bk-surface) 60%);box-shadow:inset 0 0 0 2.5px var(--bk-primary),0 3px 7px rgb(0 0 0/.28)}
`;

/** What the product of a page stands on. */
const BOARD = "[data-gallery-stage]:has(img)::before";
/** One of our cut-outs that is too heavy for a shelf (product_size.client.tsx knows its size). */
const HEAVY_STAGE = `[data-store-root]:has(#real-size[data-stands=floor]) [data-gallery-stage]:has(img${CUT_OUT})`;

/** The rest of the page, only in a store that wears this look. */
export const ENAMEL_CSS = `
[data-store-root]{--t2-name:clamp(34px,10vw,60px);--t2-own:.9;--bk-letter:var(--bk-primary);--bk-letter-weight:700;--t2-letter-ground:var(--bk-surface-alt);--t2-corner:999px;--t2-button:999px;--t2-pick:999px;--t2-card:24px;--t2-tile:transparent;--t2-field:color-mix(in srgb,var(--bk-surface) 40%,white);--t2-edge:var(--bk-primary);--t2-picked:var(--bk-primary);--t2-on-picked:var(--bk-on-primary);--t2-stage:12px;--t2-thumb:10px;--t2-bar:96px;--t2-gap:24px;--t2-wide:92rem;--t2-side:2rem}
${FOOT_UNDER_PROMISES}
[data-store-root]{background:var(--bk-surface)}
/* This title font has a narrow space: «ضيف للسلة» read as one word. */
[data-store-root] :is(.font-bk-display,.font-display,.font-headline){word-spacing:.16em}
[data-store-root] :is(.font-bk-body,.font-body){word-spacing:0}
/* A customer who comes back finds the last order on top of the page: clear of the awning. */
main>section:first-child{padding-top:36px}
[data-pdp-info-plain] h1{line-height:1.3;font-weight:700;color:var(--bk-primary-text)}
[data-pdp-info-plain]>div>bdi{font-size:clamp(26px,7vw,38px);line-height:max(36px,1.15em);font-weight:700}
[data-section-type="pdp_gallery"] section{padding-inline:16px}
[data-store-root] :is([data-section-type="cart_line_items"],[data-section-type="checkout_form"],[data-section-type="pdp_gallery"],[data-section-type="order_tracker"],[data-section-type="policy_content"]){padding-top:22px}
/* The product stands on the wall's own shelf: a cut-out on its board, a shop's photo as a print at its edge. */
[data-gallery-stage]{isolation:isolate;overflow:visible;background-color:transparent;--in:14px}
[data-gallery-stage]>div{border-radius:inherit}
${BOARD}{content:"";position:absolute;z-index:-1;left:calc(50% - 50vw);width:100vw;top:calc(100% - var(--in));${shelf(22)}}
[data-gallery-stage]:has(img${CUT_OUT}){--in:17px}
${HEAVY_STAGE}{--in:30px}
${HEAVY_STAGE}::before{height:${FLOOR_HIGH}px;background:${FLOOR}}
[data-section-type="pdp_gallery"] img${CUT_OUT}{padding:4% 4% 0;object-position:50% 100%}
:is([data-section-type="cart_line_items"],[data-section-type="cart_summary"],[data-section-type="checkout_form"],[data-section-type="checkout_order_summary"]) :not(h1,h2,[class*="material"]){font-family:var(--bk-font-body)!important}
${BOLD_AT_MOST}
${PRODUCT_PAGE_CSS}
@media (max-width:1023.98px){${keepsShape(STAGE_PHOTO, { drawn: PRINT, room: "6px", block: "end", crop: STAGE_CROP })}}
[data-gallery-thumbs]{margin-top:30px}
/* This title font is small for its size: what is written in it on a product page is set larger. */
:is([data-buy-button] button,[data-buy-cluster]>a[href^="https://wa.me"]){font-size:21px;font-weight:700}
[data-buy-bar] button{font-size:19px;font-weight:700}
[data-section-type="accordion_richtext"] button>span{font-size:20px}
[data-section-type="product_facts"] h2{font-size:28px;color:var(--bk-primary-text)}
dl[data-facts] dd{font-size:20px}
dl[data-facts="plate"]{border:0;border-radius:20px;padding:15px 14px;${GLOSS};box-shadow:inset 0 0 0 .5px rgb(40 20 5/.3),inset 0 0 0 5px var(--bk-surface),inset 0 0 0 6.5px var(--bk-primary),0 6px 6px -5px rgb(40 20 5/.44)}
@media (min-width:1024px){
[data-gallery-stage]{--in:18px}
${keepsShape(STAGE_PHOTO, { drawn: PRINT, room: "10px", under: "8px", block: "end", inline: "start" })}
/* The board comes in from the wall beside the window's edge, and ends past the photo. */
${BOARD}{left:0;width:100%;${shelf(30)}}
[data-gallery-stage]:has(img${CUT_OUT}){--in:33px}
@supports (grid-template-columns:subgrid){
${PHOTO_FROM_THE_EDGE}
[data-gallery-stage]:not(${ARABIC}):has(img)::before{left:-50vw;width:calc(100% + 50vw)}
[data-gallery-stage]${ARABIC}:has(img)::before{width:calc(100% + 50vw)}
}
/* A shelf has an end, a floor fades out before the words. */
[data-gallery-stage]{--ends:-90deg}
[data-gallery-stage]${ARABIC}{--ends:90deg}
${HEAVY_STAGE}::before{-webkit-mask-image:linear-gradient(var(--ends),transparent,#000 180px);mask-image:linear-gradient(var(--ends),transparent,#000 180px)}
[data-section-type="pdp_gallery"]:has([data-gallery-thumbs]){--small:7.25rem}
[data-gallery-thumbs]{margin-top:36px}
}
`;
