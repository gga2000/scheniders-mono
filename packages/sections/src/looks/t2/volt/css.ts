// Volt's page-wide skin: silver ground, every part of the page a tile. The
// shared product, cart and order sections keep their markup; only their
// surfaces change, and only inside a store that wears this look.

import { foldsOver, UNFOLD } from "../fold";
import { FILLS_BOX } from "../kit";
import { BOLD_AT_MOST, evenGround, keepsShape, OPEN_ORDER_FORM, PRODUCT_PAGE_CSS } from "../page-skin";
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

/** The look's dark tile. What the opening says about its phone stands on it, and
 *  so does what every product's page and every large tile of a wall says. */
const DARK_COLOURS = `
[data-store-root]{--vt-ground:var(--bk-ink);--vt-on:var(--bk-surface);--vt-quiet:color-mix(in srgb,var(--bk-surface) 68%,var(--bk-ink))}`;
const WORDS_ON_DARK = "--bk-ink:var(--vt-on);--bk-ink-soft:var(--vt-quiet);--bk-primary-text:var(--bk-primary-on-ink);--bk-danger-text:var(--bk-primary-on-ink)";

/** Sizes are parts of the tile's own width (`cqi`); the first one of a pair is
 *  for a browser that does not know them. */
const LARGE = `
& .vt-words{${WORDS_ON_DARK};--bk-surface:var(--vt-ground);--bk-primary:var(--bk-button-on-ink);--bk-on-primary:var(--bk-words-on-ink-button);color:var(--vt-on);background-color:var(--vt-ground)}
& .vt-name{-webkit-line-clamp:4;padding-bottom:.24em;font-family:var(--bk-font-display);font-weight:700;line-height:1.35}
& .vt-name[data-long]{--long:.78;padding-bottom:.115em;line-height:1.56}
& .vt-specs{display:block}`;
/** The words in one half, the photo free in the other. */
const BESIDE = `${LARGE}
& .vt-photo{position:absolute;inset-block:0;inset-inline-end:0;width:48%;aspect-ratio:auto}
& .vt-words{width:52%}`;
/** On a computer a large tile has room for the button's word. */
const PILL = `
& .vt-add{width:auto;padding-inline:1.25em}
& .vt-add>span{display:inline}`;

/** As tall as a shop's photo may be beside the words and still cover its half
 *  (57vw), whatever the words are. The facts take the room the name leaves: one
 *  that finds none starts a second column, and that is cut off. */
const FACTS_THAT_FIT = `
&[data-own] .vt-specs{flex:1 1 0;min-height:0;display:flex;flex-flow:column wrap;overflow:hidden}
&[data-own] .vt-specs::before{content:"";width:100%;height:1px}
&[data-own] .vt-specs>*{width:100%}`;

/** On a computer's large tiles a shop's photo has its own shape, over the name or
 *  at the end of the tile, and the dark ground of the words goes on round it. */
const PRINT = "border-radius:14px";
const ON_DARK = `
&[data-own]{background-color:var(--vt-ground)}`;
const OVER_NAME = `${ON_DARK}${keepsShape("&[data-own] .vt-photo", { drawn: PRINT, room: "12px", under: "2px" })}`;
const AT_END = `${ON_DARK}${keepsShape("&[data-own] .vt-photo", { drawn: PRINT, room: "12px", block: "center", inline: "end" })}`;

const WALL = wallCss(".volt-wall", VOLT_WALL, {
  phone: {
    lying: `&{min-height:clamp(288px,74vw,440px);--most:30px}
&[data-own]{min-height:min(57vw,440px)}${BESIDE}
& .vt-words{padding:16px 8px 8px;padding-inline-start:16px}
&[data-own] .vt-photo{--photo-crop:.16}
& .vt-name{font-size:21px;font-size:calc(clamp(20px,5.6cqi,38px)*var(--long,1))}
& .vt-specs{margin:10px 0 0;margin-inline-end:2px;font-size:12.5px;line-height:2}${FACTS_THAT_FIT}`,
  },
  computer: {
    lying: `&{min-height:clamp(300px,29vw,440px);--pad:28px;--most:42px}${BESIDE}${PILL}${AT_END}
& .vt-words{padding:28px}
& .vt-name{font-size:30px;font-size:calc(clamp(21px,4.9cqi,36px)*var(--long,1))}
& .vt-specs{margin-top:16px;font-size:15px;line-height:2.5}
& .vt-put,& .vt-add,& .vt-step{height:52px;font-size:17px}`,
    big: `&{--pad:40px;--most:48px}${LARGE}${PILL}${OVER_NAME}
& .vt-photo{flex:1;aspect-ratio:auto}
& .vt-words{flex:none;padding:24px 28px 28px}
& .vt-specs{margin-top:10px;font-size:15px;line-height:2.4}
& .vt-name{font-size:34px;font-size:calc(clamp(24px,5.2cqi,38px)*var(--long,1))}
& .vt-put,& .vt-add,& .vt-step{height:56px;font-size:18px}`,
    band: `&{min-height:clamp(380px,36vw,560px);--pad:36px;--most:62px}${BESIDE}${PILL}${AT_END}
& .vt-words{padding:clamp(28px,3.4cqi,52px)}
& .vt-name{font-size:50px;font-size:calc(clamp(34px,4.3cqi,64px)*var(--long,1));line-height:1.25}
& .vt-specs,& .vt-buy{max-width:30rem}
& .vt-specs{margin-top:clamp(12px,2cqi,28px);font-size:17px;line-height:2.7}
& .vt-put,& .vt-add,& .vt-step{height:60px;font-size:19px}`,
  },
});

/** The price is as large as its line has room for. On a phone − and + lie over
 *  that line while they are in use, then fold into the count (add.client.tsx).
 *  What goes into the cart is lit by the flash of the opening for a moment. */
const BUY = `
.vt-photo::after{content:"";position:absolute;inset:0;background:radial-gradient(circle at 50% 46%,#fff 24%,rgb(255 255 255/.5) 60%,transparent 82%);opacity:0;pointer-events:none}
@media (prefers-reduced-motion:no-preference){.vt-photo:has(~.vt-words .vt-step:not([data-folded]))::after{animation:vt-shot .55s ease-out}}
.vt-price{font-size:min(var(--most,22px),calc((100cqi - 8px - 11px*var(--unit))/var(--ems)))}
@media (min-width:1024px){.vt-price{font-size:min(var(--most,28px),calc((100cqi - 14px - 14px*var(--unit))/var(--ems)))}.vt-unit{font-size:14px}.vt-step{min-width:132px}}
@media (max-width:1023.98px){
.vt-put{position:static}
${foldsOver({ steps: ".vt-step", row: ".vt-buy", under: ".vt-cost", count: "44px", width: "calc(100% + 8px)" })}
}
${UNFOLD}
@keyframes vt-shot{14%{opacity:1}}`;

/** Two products face to face: their bars grow out of the middle while the page is scrolled to them. */
const FACE_TO_FACE = `
@media (prefers-reduced-motion:no-preference){@supports (animation-timeline:view()){.vt-bar{animation:vt-grow linear both;animation-timeline:view();animation-range:entry 0% cover 34%}}}
@keyframes vt-grow{from{max-width:0}to{max-width:100%}}`;

/** The wall behind the phone of our own opening photo. */
const PHOTO_GROUND = evenGround(".vt-day", {
  left: "#bfc6cd,#c1c8ce,#c3c9cf,#c3c9ce,#c2c7cd,#c0c5ca,#bcc2c7,#b9bfc4,#b4bbc1",
  right: "#ccd2d8,#d0d5da,#d2d7dc,#d3d7dc,#d3d6da,#d1d4d8,#cfd1d5,#ccced1,#c9cace",
  across: [0, 0.38, 0.7, 0.92, 0.99, 1],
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
${PHOTO_GROUND}
/* In the middle of the light the phone's inside is seen through its back. */
.vt-inside{position:absolute;inset:0;overflow:hidden;visibility:hidden;pointer-events:none;--seen:calc(var(--r,0px)*var(--in,1));--lens:radial-gradient(circle var(--seen) at var(--x,50%) var(--y,50%),#000 91%,transparent 100%);-webkit-mask-image:var(--lens);mask-image:var(--lens)}
[data-lit] .vt-inside{visibility:visible}
.vt-inside img{opacity:0;transition:opacity .4s ease-out}
.vt-inside[data-ready] img{opacity:1}
.vt-night{position:absolute;inset:0;overflow:hidden;background-color:var(--dark);opacity:0;pointer-events:none;--hole:radial-gradient(circle var(--r,0px) at var(--x,50%) var(--y,50%),rgb(0 0 0/.04) 0 48%,rgb(0 0 0/.42) 74%,#000 100%);-webkit-mask-image:var(--hole);mask-image:var(--hole);transition:opacity .3s ease-out}
.vt-night:empty{background-color:color-mix(in srgb,var(--dark) 94%,transparent)}
[data-lit] .vt-night{opacity:1;transition-duration:.12s}
[data-lit] .vt-room{touch-action:pan-y}
/* The light walks to the copper ring inside the phone. */
.vt-aim{position:absolute;left:58.6%;top:72%}
.vt-flash{position:absolute;left:var(--fx);top:var(--fy);width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:99px;cursor:pointer}
.vt-flash::before{content:"";position:absolute;inset:6px;border:2.5px solid #fff;border-radius:99px;opacity:0}
[data-lit] .vt-flash::before{display:none}
.vt-pop{position:absolute;left:var(--fx);top:var(--fy);width:170%;aspect-ratio:1;margin:-85% 0 0 -85%;border-radius:50%;background:radial-gradient(closest-side,#fff 0 4%,rgb(255 251 243/.72) 12%,rgb(255 244 226/.2) 42%,transparent 74%);opacity:0}
.vt-switch{background-color:var(--bk-surface-alt);color:var(--bk-ink);box-shadow:0 10px 26px -12px rgb(0 0 0/.5);transition:background-color .3s,color .3s}
[data-lit] .vt-switch{background-color:color-mix(in srgb,var(--dark) 72%,transparent);color:#fff;box-shadow:inset 0 0 0 1.5px rgb(255 255 255/.34)}
.vt-hint{color:#fff;text-shadow:0 1px 10px #000}
@media (hover:hover){.vt-hint{display:none}}
.vt-words{transition:background-color .3s,color .3s}
/* In the store editor its line can be written on where it stands. */
[data-preview] .vt-words>*{pointer-events:auto}
/* As light on the letters stops at the box of their line, the box holds the dots and tails too. */
.vt-line{margin-block:-.2em;margin-inline-start:var(--out);padding-block:.2em}
@media (max-width:1023.98px){.vt-say{display:contents}}
@media (min-width:1024px){
.vt-say{flex:1 1 0;min-height:0;container-type:size;--tw:100cqw;--th:100cqh}
.vt-say .vt-line{font-size:clamp(36px,min(11.4vw,18svh,${FILLS_BOX}),196px);line-height:var(--lead)}
}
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

/** The categories on a phone's home screen (bento_links.tsx). The words lie on
 *  our own picture, a light sky over deep sand, whatever the shop's colours
 *  are; of the brand they take the colour of the sand. */
const HOME_SCREEN = `
.vh-screen{min-height:580px;color:#fff}
.vh-wall{background:linear-gradient(#cbcccd,#e3e4e4 56%,color-mix(in srgb,var(--bk-primary) 78%,#000) 66%)}
.vh-wall::after{content:"";position:absolute;inset:0;background-color:var(--bk-primary);mix-blend-mode:hue}
.vh-land{top:32%}
.vh-land img{object-position:50% 0}
.vh-soft{opacity:0;filter:blur(18px)}
.vh-heading{color:#111315}
[data-wall] .vh-wall{background:#23262a}
[data-wall] .vh-wall::after{background:linear-gradient(rgb(0 0 0/.52),rgb(0 0 0/.1) 42%,rgb(0 0 0/.5));mix-blend-mode:normal}
[data-wall] .vh-land{top:0}
[data-wall] .vh-land img{object-position:center}
[data-wall] .vh-soft{transform:scale(1.2)}
[data-wall] .vh-heading{color:#fff}
.vh-grid{--cols:3;grid-template-columns:repeat(var(--cols),minmax(0,1fr));gap:14px}
.vh-grid:is([data-folders="2"],[data-folders="4"]){--cols:2}
.vh-round{border-radius:24%}
.vh-folder{background-color:rgb(255 255 255/.42)}
.vh-tile{background-color:#fff}
.vh-face{inset:9%;display:grid;grid-template-columns:1fr 1fr;align-content:center;gap:7%}
.vh-face[data-face="1"]{inset:15%;grid-template-columns:1fr}
.vh-face[data-face="3"]>:last-child{grid-column:1/-1;width:46.5%;justify-self:center}
.vh-cluster{align-content:center;gap:9%;padding:3%}
.vh-label{text-shadow:0 1px 3px rgb(0 0 0/.4),0 0 16px rgb(0 0 0/.3)}
.vh-sheet{--per:3;--cell:minmax(0,1fr);scroll-margin:84px 0 16px;color:#111315}
.vh-sheet:is([data-goods="2"],[data-goods="3"],[data-goods="4"]){--per:2;--cell:minmax(0,144px)}
.vh-sheet[data-goods="1"]{--per:1;--cell:minmax(0,208px)}
.vh-goods{grid-template-columns:repeat(var(--per),var(--cell));justify-content:center;gap:14px 12px}
/* Three stand in it as they do in the closed folder. */
@media (max-width:1023.98px){.vh-sheet[data-goods="3"] .vh-goods>:last-child{grid-column:1/-1;justify-self:center;width:min(144px,50% - 6px)}}
.vh-ground{border-radius:34px;background-color:rgb(255 255 255/.7)}
.vh-shut{background-color:rgb(17 19 21/.09)}
.vh-all{background-color:#111315;color:#fff}
@media (max-width:767.98px){.vh-sheet:not([data-goods="1"]){width:100%}[data-rows="3"]:not([data-wall]) .vh-land{top:20%}}
@media (min-width:768px){.vh-grid{grid-template-columns:repeat(4,minmax(0,190px))}}
@media (min-width:1024px){
.vh-screen{min-height:clamp(600px,46vw,740px)}
.vh-grid{grid-template-columns:repeat(var(--n),minmax(0,264px));gap:clamp(14px,1.7vw,28px)}
.vh-goods{grid-template-columns:repeat(var(--count),minmax(0,260px));gap:22px}
}
@media (hover:hover){.vh-folder:hover{background-color:rgb(255 255 255/.56)}}
@media (prefers-reduced-motion:no-preference){
.vh-soft{transition:opacity .36s ease}
.vh-sharp{transition:opacity .2s ease}
[data-open] .vh-sharp{transition-delay:.18s}
.vh-rest{transition:opacity .22s ease,transform .44s cubic-bezier(.22,.9,.24,1)}
[data-open] .vh-rest{transform:scale(.94)}
.vh-folder{transition:transform .22s cubic-bezier(.2,.7,.3,1),background-color .2s}
.vh-folder:active{transform:scale(.94)}
}
[data-open]>.vh-rest{opacity:0}
[data-open] .vh-soft{opacity:1}
[data-open] .vh-sharp{opacity:0}`;

/** The menu: the same screen at night, its words white on it, its corners under
 *  a thumb. What moves is a phone being unlocked. */
const MENU = `
.vh-menu{background:#0c0d0f;color:#fff}
.vh-menu .vh-wall{background:linear-gradient(#0c0d0f,#25272b 40%)}
.vh-menu .vh-land{top:24%}
.vh-menu .vh-land img{filter:brightness(.62)}
.vh-out{background-color:#fff;color:#111315}
.vh-glass{background-color:rgb(255 255 255/.17)}
/* As large as the screen's height lets every row stand over the dock. */
.vh-apps{grid-template-columns:repeat(var(--cols),minmax(0,1fr));max-width:clamp(272px,calc(((100svh - var(--rest))/var(--rows) - 58px)*var(--cols) + 20px*var(--cols) + 12px),460px)}
.vh-dock{grid-template-columns:repeat(var(--n),minmax(0,1fr));margin-bottom:env(safe-area-inset-bottom,0px)}
@media (prefers-reduced-motion:no-preference){
.vh-app{animation:vh-app .52s cubic-bezier(.2,.85,.25,1) both}
.vh-menu .vh-land{animation:vh-land .8s cubic-bezier(.2,.85,.25,1) both;transform-origin:50% 100%}
.vh-dock{animation:vh-dock .46s .06s cubic-bezier(.2,.85,.25,1) both}
}
@keyframes vh-app{from{opacity:0;transform:translate(calc(var(--x)*58px),calc(var(--y)*58px)) scale(1.35)}}
@keyframes vh-land{from{transform:scale(1.16)}}
@keyframes vh-dock{from{opacity:0;transform:translateY(40px)}}`;

/** A category's page: its name in the sky over the same dunes. */
const SKY = `
.vt-sky{color:#111315;--land:112px;--dip:28px;padding-bottom:calc(var(--land) - var(--dip))}
/* A title stands between the dunes, a little lower than their crest. One long
 * enough to reach the crest at its far end stands over it. */
.vt-sky h1{padding-bottom:clamp(0px,(var(--ems)*var(--bk-display-wide,1.2)*1em - 52cqi)*.36,var(--dip) + 6px)}
/* What the merchant wrote about the category is small: it keeps clear of the sand. */
.vt-sky:has(p){--dip:-4px}
.vt-sky .vh-wall{background:linear-gradient(#c6c8ca,#e6e7e7 82%)}
.vt-sky .vh-land{top:auto;height:var(--land)}
.vt-sky[data-side="left"] .vh-land{transform:scaleX(-1)}
@media (min-width:1024px){.vt-sky{--land:clamp(170px,16vw,250px);--dip:clamp(60px,6vw,80px)}}`;

/** The page of a product: what the opening says about a device on its dark tile,
 *  every product says on the same one, right under its photo. The numbers
 *  (spec_bar.tsx) and the name with its price are two sections; one after the
 *  other they are one tile. */
const NUMBERS = '[data-section-type="spec_bar"]';
const NAME = '[data-section-type="pdp_info_block"]';
/** The numbers with the name right after them. */
const JOINED = `div:has(>${NUMBERS} .vt-readout)+div>${NAME}`;
const DARK_TILE = `
${NUMBERS}>section{padding:6px 8px 0}
${NAME}{${WORDS_ON_DARK}}
${NAME}>section{margin:6px 8px 0;padding:18px 20px 20px!important;border-radius:28px;background-color:var(--vt-ground)}
div:has(>${NUMBERS}):has(+div>${NAME}) .vt-readout{border-end-start-radius:0;border-end-end-radius:0;border-bottom:1px solid color-mix(in srgb,var(--vt-on) 15%,var(--vt-ground))}
${JOINED}>section{margin-top:0;border-start-start-radius:0;border-start-end-radius:0}
[data-section-type="product_facts"] a[href^="#"]{border:0;border-radius:20px;background-color:var(--bk-surface-alt);padding-inline:16px}
@media (min-width:1024px){
${NUMBERS}>section{padding-top:0!important}
${NAME}>section{margin-inline:0;margin-top:0;padding:24px 28px 28px!important}
}`;

/** The drawings; every section that uses one carries them (see paint.tsx). */
export const VOLT_PARTS = `${DARK_COLOURS}${BUY}${FACE_TO_FACE}${TORCH}${HOME_SCREEN}${MENU}${SKY}
@keyframes volt-in{from{opacity:0;transform:translateY(18px)}}
@keyframes volt-photo{from{transform:scale(1.08)}}
@media (prefers-reduced-motion:no-preference){
.volt-in{animation:volt-in .7s cubic-bezier(.2,.8,.2,1) both}
.volt-photo{animation:volt-photo 1.2s cubic-bezier(.2,.8,.2,1) both}
@supports (animation-timeline:view()){
.volt-rise{animation:volt-in linear both;animation-timeline:view();animation-range:entry 0% entry 45%}
}}
/* The name of a category stands right under the header's tiles, as the opening does. */
[data-section-type=product_grid]:has(.vt-lead)>section{padding-top:0}
/* The row of categories runs to the window's edge, and this box stands closer to it than others do. */
@media (max-width:639.98px){.volt-box [data-catalog-rail]{margin-inline:-.5rem;padding-inline:.5rem}}
.volt-track{scrollbar-width:none}.volt-track::-webkit-scrollbar{display:none}
${WALL}${moreTileCss(".volt-wall", { ground: "var(--bk-ink)", ink: "var(--bk-surface)", number: "var(--bk-primary-on-ink)", pill: "var(--bk-primary)", pillInk: "var(--bk-on-primary)", corner: "24px", pillCorner: "99px" })}`;

/** The rest of the page, only in a store that wears this look. */
export const VOLT_CSS = `
[data-store-root]{--t2-name:clamp(28px,8vw,44px);--t2-own:1.2;--bk-letter:color-mix(in srgb,var(--bk-primary) 46%,var(--bk-surface-alt));--bk-letter-weight:700;--t2-letter-ground:color-mix(in srgb,var(--bk-primary) 12%,var(--bk-surface-alt));--t2-corner:20px;--t2-button:22px;--t2-pick:18px;--t2-card:22px;--t2-tile:var(--bk-surface-alt);--t2-edge:color-mix(in srgb,var(--bk-ink) 9%,transparent);--t2-picked:var(--bk-ink);--t2-on-picked:var(--bk-surface);--t2-stage:28px;--t2-thumb:16px;--t2-bar:70px;--t2-gap:0px;--t2-name-gap:28px;--t2-wide:92rem;--t2-side:1rem}
[data-store-root]{background:var(--bk-surface)}
[data-section-type="pdp_gallery"] section{padding:0 8px}
[data-section-type="pdp_gallery"] section>div{max-width:none}
[data-pdp-info-plain] h1{line-height:1.42;font-weight:700}
[data-pdp-info-plain]>div>bdi{font-size:clamp(34px,9vw,52px);line-height:max(36px,1.15em);font-weight:700}
[data-section-type="trust_strip"] li,[data-section-type="cart_line_items"] article{border-radius:20px}
@media (min-width:1024px){[data-store-root]:has([data-section-type="cart_summary"]) [data-section-type="site_footer"]{padding-top:3.5rem}}
${BOLD_AT_MOST}
${PRODUCT_PAGE_CSS}${DARK_TILE}
${OPEN_ORDER_FORM}
[data-section-type="checkout_form"] ol+div{background-color:var(--bk-surface-alt)!important}
`;
