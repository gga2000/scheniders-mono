// Night desk's page-wide skin: a dark room and one line of light. `.nd-beam`
// is that line, the only glow on the page. The light is the main colour made
// readable on the dark, so a black or navy brand still has one.

import { foldsOver, UNFOLD } from "../fold";
import { FILLS_BOX } from "../kit";
import { behindHeader, BOLD_AT_MOST, OPEN_ORDER_FORM, PRODUCT_PAGE_CSS, SMALL_PHOTOS, STAGE_PHOTO } from "../page-skin";
import { LAST, moreTileCss, wallCss, type Rhythm } from "../wall";
import { SHADES, STRIP } from "./light";
import { LEDS, thingsAt } from "./things";

/** One large photo, four small ones, then two lying ones. */
export const NIGHT_WALL: Rhythm = {
  group: 7,
  phone: [
    { shape: "lying", at: 1 },
    { shape: "band", at: 2, left: LAST },
    { shape: "band", at: 4, left: LAST },
    { shape: "band", at: 6, left: LAST },
  ],
  computer: [
    { shape: "big", at: 1, left: [4], turns: true },
    { shape: "lying", at: 1, left: [2, 3] },
    { shape: "lying", at: 2, left: LAST },
    { shape: "lying", at: 4, left: LAST },
    { shape: "lying", at: 6, left: [2] },
    { shape: "lying", at: 7 },
    { shape: "band", at: 1, left: LAST },
    { shape: "band", at: 6, left: LAST },
  ],
};

/** Sizes are parts of the tile's own width (`cqi`); the first one of a pair is
 *  for a browser that does not know them. */
const LARGE = `
& .nd-name{margin-top:-.1em;padding:.1em 0 .28em;font-family:var(--bk-font-display);font-weight:700;line-height:1.25;text-wrap:balance}
& .nd-name[data-long]{--long:.8;padding-bottom:.085em;line-height:max(1.46,var(--t2-lines,0))}
& .nd-add{display:inline-flex;width:auto;padding-inline:1.3em;border:0;background:var(--bk-primary);color:var(--bk-on-primary);outline:1.5px solid var(--bk-button-edge);outline-offset:-1.5px}
& .nd-add>span{display:inline}
& .nd-edge{display:block}`;
/** The photo stands at the tile's end, the words on the dark beside it: ours
 *  melts into that dark, a shop's own ends on a line of light. */
const BESIDE = `${LARGE}
&{flex-direction:row-reverse}
& .nd-photo{aspect-ratio:auto}
& .nd-words{flex:1;flex-direction:column;align-items:flex-start;justify-content:flex-end;gap:20px;min-width:0}
& .nd-words>div{align-self:auto}
& .nd-name{-webkit-line-clamp:4}
& .nd-edge{inset-block:0;inset-inline-start:auto;width:3px;height:auto}
&:not([data-own]) .nd-photo{-webkit-mask-image:linear-gradient(to var(--to),transparent 8%,#000 56%);mask-image:linear-gradient(to var(--to),transparent 8%,#000 56%)}
&:not([data-own]) .nd-words{margin-inline-end:-12cqi}
&:not([data-own]) .nd-edge{display:none}`;

const WALL = wallCss(".nd-wall", NIGHT_WALL, {
  phone: {
    lying: `${LARGE}
& .nd-words{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;column-gap:12px;padding:18px 16px}
& .nd-words>div{display:contents}
& .nd-words>div>*{grid-column:1}
& .nd-words>div>.nd-name{grid-column:1/-1}
& .nd-words>span:not(.nd-edge){grid-column:2;grid-row:2/span 2}
& .nd-name{font-size:30px;font-size:calc(clamp(26px,7.8cqi,58px)*var(--long,1))}
& .nd-price{font-size:24px;font-size:clamp(24px,6.4cqi,40px)}
& .nd-add,& .nd-step{height:48px}`,
    band: `${BESIDE}
& .nd-photo{width:58%;aspect-ratio:13/15}
& .nd-words{gap:14px;padding:16px 16px 16px 8px}
:is(:lang(ar),:lang(ckb),:lang(ku)) & .nd-words{padding:16px 16px 16px 8px}
& .nd-name{font-size:24px;font-size:calc(clamp(20px,6.2cqi,48px)*var(--long,1))}
& .nd-price{font-size:22px;font-size:clamp(16px,calc((42cqi - 52px)/var(--ems)),34px)}
& .nd-add,& .nd-step{height:48px}`,
  },
  computer: {
    lying: `&{aspect-ratio:8/5}${BESIDE}
& .nd-photo{width:58%}
&[data-own] .nd-photo{--photo-crop:.16}
& .nd-words{padding:28px 24px 28px 28px}
& .nd-name{font-size:38px;font-size:calc(clamp(26px,5.8cqi,46px)*var(--long,1))}
& .nd-price{font-size:28px;font-size:clamp(24px,4.4cqi,34px)}
& .nd-add,& .nd-step{height:52px;font-size:17px}`,
    big: `&{aspect-ratio:auto;min-height:440px}${LARGE}
& .nd-photo{flex:1;aspect-ratio:auto;min-height:0}
& .nd-words{flex:none;padding:32px}
& .nd-name{font-size:52px;font-size:calc(clamp(34px,7.6cqi,60px)*var(--long,1))}
& .nd-price{font-size:34px;font-size:clamp(26px,5cqi,40px)}
& .nd-add,& .nd-step{height:56px;font-size:18px}`,
    band: `&{aspect-ratio:auto;height:clamp(420px,40vw,620px)}${BESIDE}
& .nd-photo{width:52%}
& .nd-words{gap:24px;padding:clamp(28px,3.6cqi,56px)}
& .nd-name{font-size:72px;font-size:calc(clamp(44px,6cqi,92px)*var(--long,1))}
& .nd-price{font-size:42px;font-size:clamp(32px,3.4cqi,50px)}
& .nd-add,& .nd-step{height:60px;font-size:19px}`,
  },
});

/** On a phone's small tile the name has the whole line, and the price stands
 *  level with the button under it. There is no room for − n + beside that price:
 *  it lies over it while it is in use, and leaves the count in the button's place. */
const SMALL_TILE = `
@container (max-width:300px){
article>.nd-words{display:grid;grid-template:auto 1fr/minmax(0,1fr) auto;align-items:end;gap:4px 8px}
article>.nd-words>div{display:contents}
article>.nd-words>div>*{grid-column:1}
article>.nd-words>div>.nd-name+p:last-child{min-height:44px;align-content:center}
article>.nd-words>div>.nd-name{grid-column:1/-1}
article>.nd-words>:not(div,.nd-edge){grid-column:2;grid-row:2}
article>.nd-words:has(>div>p+p)>:not(div,.nd-edge){grid-row:2/span 2}
.nd-words>.nd-put{position:static;min-width:44px;min-height:44px}
.nd-words>.nd-put>.nd-add{position:relative;z-index:10}
${foldsOver({ steps: ".nd-step", row: ".nd-words", under: ".nd-name~p", count: "44px", width: "calc(100% - 32px)", at: "bottom:20px;inset-inline-end:16px" })}
}
${UNFOLD}`;

/** A part of the desk that lies across two columns: its photo first, its words
 *  on the dark beside it. Ours melts into that dark, a shop's own ends on a line
 *  of light. */
const lies = (part: string): string => `
${part}{grid-column:span 2;flex-direction:row}
${part} .nd-shot{flex:none;width:62%;aspect-ratio:4/5;--photo-crop:.16}
${part} .nd-says{flex:1;justify-content:flex-end;padding-bottom:var(--under)}
${part} .nd-says a{margin-inline-end:0;-webkit-line-clamp:4}
${part} .nd-costs{margin-top:.5em}
${part}:not([data-own]) .nd-shot>div{-webkit-mask-image:linear-gradient(to var(--to),#000 48%,transparent 98%);mask-image:linear-gradient(to var(--to),#000 48%,transparent 98%)}
${part}:not([data-own]) .nd-says{margin-inline-start:-8%}
${part}[data-own] .nd-shot::after{content:"";position:absolute;inset-block:0;inset-inline-end:0;width:3px;background:var(--bk-primary-text);box-shadow:0 0 28px 3px var(--glow);pointer-events:none}`;

/** The desk's parts, by how many there are. The first of three or more has the
 *  large photo, the rest stand in pairs, and the last of an even number lies
 *  across: no set leaves a hole. On a computer they fill two rows beside the
 *  total, eight of them three. */
const SET = `
.nd-set{--under:16px;grid-template-columns:repeat(2,minmax(0,1fr))}
.nd-shot{aspect-ratio:6/5}
.nd-part[data-own] .nd-shot{aspect-ratio:13/15}
.nd-kind{font-size:clamp(21px,calc(11px + 7cqi),46px)}
[data-preview] .nd-kind{pointer-events:auto}
.nd-itself{font-size:clamp(17px,calc(8px + 5.4cqi),32px)}
.nd-costs{font-size:clamp(16px,calc(8px + 4.2cqi),26px)}
.nd-sum{font-size:clamp(20px,7vw,27px)}
.nd-set:not([data-parts="2"])>:first-child{grid-column:1/-1}
.nd-set:not([data-parts="2"])>:first-child .nd-tick{width:36px;height:36px}${lies(".nd-part:nth-child(2n+4):last-child")}
@media (min-width:1024px){
.nd-sum{font-size:min(56px,calc((100cqi - 8px - 15px*var(--unit))/(var(--ems)*max(1.2,var(--bk-display-wide,1.2)))))}
.nd-set{--under:60px;grid-template-columns:repeat(4,minmax(0,1fr))}
.nd-set[data-parts="2"]{grid-template-columns:repeat(2,minmax(0,1fr))}
.nd-part .nd-shot{flex:1 0 auto}
.nd-part .nd-says{flex:none;min-height:88px}
.nd-set:not([data-parts="2"])>:first-child{grid-column:span 2;grid-row:span 2}
.nd-set:not([data-parts="2"])>:first-child .nd-shot{flex:1 1 0;aspect-ratio:auto;min-height:0;--photo-crop:.18}${lies('.nd-set[data-parts="3"]>:nth-child(n+2)')}
}
@media (min-width:1024px) and (max-width:1279px){${lies(':is(.nd-set[data-parts="6"]>:nth-child(n+4),.nd-set[data-parts="7"]>:nth-child(n+6))')}
}
@media (min-width:1280px){.nd-set:is([data-parts="6"],[data-parts="7"]){grid-template-columns:repeat(5,minmax(0,1fr))}}`;

/** A window wider than it is tall takes the wide photo of the desk. */
export const WIDE_DESK = "(min-width:560px) and (orientation:landscape)";
const TRACK = `box-sizing:border-box;height:12px;border:0;border-radius:99px;background:radial-gradient(circle at 50% 50%,rgb(255 255 255/.85) 0 1px,transparent 3.5px) 50% 50%/13px 100%,var(--strip)`;
const THUMB = "box-sizing:border-box;width:34px;height:34px;border:5px solid #fff;border-radius:50%;background:var(--light,var(--bk-primary));box-shadow:0 0 22px var(--light,var(--bk-primary)),0 2px 8px rgb(0 0 0/.6)";
/** The desk's front edge, this far up its photo, would end in a line: it runs
 *  out into the dark before that, and leaves the keyboard its light. */
const RUNS_OUT = [[0, 1], [1.1, 0.76], [2.8, 0.38], [5.4, 0.1], [8.2, 0]];
const deskEnds = (edge: number): string => `linear-gradient(to top,${RUNS_OUT.map(([up, dark]) => `rgb(0 0 0/${dark}) ${edge + up}%`).join(",")})`;
/** What the shop sells of the things on the desk has a small light on it. A tap
 *  takes the light of the room to that one, and the button says its name and
 *  price in the place of the ways in, which keep their room under it. The light
 *  walks from one thing to the next where the browser knows the numbers. */
const POOL_AT = "radial-gradient(max(calc(var(--nd-w)*.9%),17%) max(calc(var(--nd-h)*.8%),var(--low,12%)) at calc((var(--nd-l) + var(--nd-w)/2)*1%) calc((var(--nd-t) + var(--nd-h)/2)*1%),#000 42%,rgb(0 0 0/calc(.62 + .38*var(--nd-rest))) 64%,rgb(0 0 0/calc(.18 + .82*var(--nd-rest))) 86%,rgb(0 0 0/var(--nd-rest)))";
const NUMBERS = ["l", "t", "w", "h", "rest", "lift"].map((name) => `--nd-${name}`);
const TOUCHED = `
${NUMBERS.map((name) => `@property ${name}{syntax:"<number>";inherits:true;initial-value:1}`).join("")}
.nd-spots{pointer-events:none}
${thingsAt("tall")}
${LEDS}
.nd-spot:is([data-thing=keyboard],[data-thing=mouse]){--led:14px}
.nd-spot{position:absolute;left:calc(var(--nd-l)*1%);top:calc(var(--nd-t)*1%);width:calc(var(--nd-w)*1%);height:calc(var(--nd-h)*1%);-webkit-tap-highlight-color:transparent}
[data-on]>.nd-spots>.nd-spot{pointer-events:auto}
.nd-spot::after{content:"";position:absolute;left:var(--dx);top:var(--dy);width:var(--led,18px);height:var(--led,18px);margin:calc(var(--led,18px)/-2);border-radius:50%;background:radial-gradient(circle,#fff 0 2.8px,transparent 3.5px);box-shadow:inset 0 0 0 1px rgb(255 255 255/.55),0 0 12px 1px var(--light,var(--bk-primary));opacity:0;transition:opacity .4s 1.6s,scale .2s}
[data-on]>.nd-spots>.nd-spot::after{opacity:1}
[data-touched]>.nd-spots>.nd-spot::after{transition-delay:0s}
[data-held]>.nd-spots>.nd-spot::after{opacity:.5}
[data-held]>.nd-spots>.nd-spot[aria-current]::after{opacity:0}
@media (hover:hover){.nd-spot:hover::after{scale:1.3}}
[data-touched]>.nd-room>.nd-lamp{--lamp:${POOL_AT};filter:brightness(var(--nd-lift))}
.nd-lamp{--nd-rest:1;--nd-lift:1}
[data-held]>.nd-room>.nd-lamp{--nd-rest:calc(.2/var(--nd-lift))}
/* What lies on the desk has the glow of the wall right over it: a lower light, and a brighter one. */
:is([data-touched=keyboard],[data-touched=mouse])>.nd-room{--low:6.6%}
[data-held]:is([data-touched=keyboard],[data-touched=mouse])>.nd-room>.nd-lamp{--nd-lift:2.4}
[data-held]>.nd-ways>:not(.nd-held){visibility:hidden}
.nd-held{position:absolute;inset:0}
@media (min-width:1280px){.nd-held{inset-inline-end:auto;width:max(100%,340px)}}
@media (prefers-reduced-motion:no-preference){.nd-lamp{transition:--nd-rest .5s,--nd-lift .5s}[data-held]>.nd-room>.nd-lamp{transition:${NUMBERS.map((name) => `${name} .5s cubic-bezier(.3,.7,.2,1)`).join(",")}}.nd-held>*{animation:nd-up .35s cubic-bezier(.2,.8,.2,1)}}`;
/** The opening's own desk. The photo stands so that the desk's front edge lies
 *  just over the strip of light, whatever the window: below the edge the photo
 *  falls off to black, and its box may go on under the words. --h is the
 *  opening's height, --foot what the strip and the buttons take of it, --desk
 *  what stands on the desk; the line fills the wall over it and never comes down
 *  on the screen. A second line (--sub) stands beside the desk where a wide
 *  window has the room, or takes its height from the first (--under). The shop's
 *  name (.nd-sign) lies on the dark half of the screen, clear of the headset. */
export const DESK = `
.nd-desk,[data-store-root]:has(.nd-desk) [data-bare]{--bk-ink:var(--night-ink)}
.nd-desk{--h:max(520px,min(100svh - var(--t2-over,0px),1000px));--foot:164px;--desk:56.4vw;--top:clamp(74px,10svh,92px);--tw:calc(100vw - 32px);--th:calc(var(--h) - var(--foot) - var(--desk) - var(--top) - var(--sub,0px) - 14px);isolation:isolate;display:flex;flex-direction:column;box-sizing:border-box;min-height:var(--h);padding:var(--top) 16px 24px;background:var(--night)}
.nd-line,.nd-ways,.nd-strip{position:relative;z-index:1}
.nd-line{pointer-events:none;padding-bottom:calc(var(--desk) + 38px)}
[data-preview] .nd-line>*{pointer-events:auto}
.nd-title{--hang:.2;margin-inline-start:var(--out);font-size:clamp(34px,${FILLS_BOX},38vw);line-height:var(--lead)}
.nd-room,.nd-spots{position:absolute;inset-inline-end:0;bottom:calc(var(--foot) - 37.2vw);width:100%;aspect-ratio:9/16}
.nd-room{--tower:radial-gradient(34% 15% at 82% 63%,#000 25%,transparent);--screen:radial-gradient(48% 15% at 42% 59%,#000 35%,transparent);mix-blend-mode:lighten;-webkit-tap-highlight-color:transparent}
.nd-room img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.nd-room::after{content:"";position:absolute;inset:-1px;background:linear-gradient(to bottom,#000 0%,transparent 14%),${deskEnds(20.6)}}
.nd-lamp{position:absolute;inset:0;isolation:isolate;background:#000;color:var(--light,var(--bk-primary));opacity:0;-webkit-mask-image:var(--lamp,none);mask-image:var(--lamp,none)}
.nd-colour{position:absolute;inset:0;background:currentColor;mix-blend-mode:multiply}
.nd-colour~picture img{mix-blend-mode:screen}
.nd-sign{--room:100cqw;--th:100cqh;--one:100cqh;position:absolute;left:16%;top:48.8%;width:52.5%;height:8.6%;container-type:size;display:grid;place-items:center;text-align:center}
.nd-sign>span{display:block;overflow:visible;unicode-bidi:plaintext;font-weight:700;color:color-mix(in oklab,currentColor 8%,#fff);text-shadow:0 0 .55em var(--light,var(--bk-primary)),0 1px 3px rgb(0 0 0/.5)}
[data-on]>.nd-room>.nd-lamp{opacity:1}
${TOUCHED}
.nd-strip{--strip:${STRIP};display:flex;align-items:center;gap:14px;margin-top:auto;font-family:var(--bk-font-body);font-size:16px;font-weight:600;color:var(--bk-ink)}
.nd-track{position:relative;display:flex;flex:1;min-width:0;opacity:.3}
.nd-track::before{content:"";position:absolute;inset:16px 8px;border-radius:99px;background:var(--strip);filter:blur(12px);opacity:.6}
.nd-track input{position:relative;width:100%;height:52px;margin:0;-webkit-appearance:none;appearance:none;background:none;outline:0;direction:ltr;touch-action:pan-y;cursor:grab}
[data-on]>.nd-strip .nd-track{opacity:1}
.nd-track input::-webkit-slider-runnable-track{${TRACK}}
.nd-track input::-moz-range-track{${TRACK}}
.nd-track input::-webkit-slider-thumb{-webkit-appearance:none;margin-top:-11px;${THUMB}}
.nd-track input::-moz-range-thumb{${THUMB}}
.nd-track input:focus-visible::-webkit-slider-thumb{outline:3px solid var(--bk-ink);outline-offset:3px}
.nd-track input:focus-visible::-moz-range-thumb{outline:3px solid var(--bk-ink);outline-offset:3px}
.nd-ways{order:1;margin-top:8px}
.nd-desk:not([data-plain]) .nd-room{cursor:pointer}
.nd-desk[data-plain]{--foot:108px}
.nd-desk[data-plain] .nd-ways{margin-top:auto}
.nd-line p{margin-top:40px}
@media (scripting:none){.nd-lamp,.nd-track{opacity:1}}
@media ${WIDE_DESK}{
.nd-desk{--h:max(540px,min(100svh - var(--t2-over,0px),1000px));--w:min(100vw,1.6*var(--h));--foot:128px;--desk:calc(.2278*var(--w));--top:clamp(80px,13svh,124px);--in:max(40px,(100vw - 96rem)/2 + 40px);--tw:calc(100vw - 2*var(--in));--under:clamp(0px,(400px - (100vw - .82*var(--w) - var(--in)))*999,var(--sub,0px));--th:calc(var(--h) - var(--foot) - var(--desk) - var(--top) - var(--under) - 14px);display:grid;grid-template:1fr auto/auto minmax(0,1fr);column-gap:32px;align-items:center;padding:var(--top) var(--in) 40px}
.nd-line{grid-column:1/-1;align-self:start;padding-bottom:calc(var(--desk) + 46px - var(--sub,0px) + var(--under))}
.nd-title{font-size:clamp(40px,${FILLS_BOX},250px)}
.nd-room,.nd-spots{width:var(--w);aspect-ratio:16/9;bottom:calc(var(--foot) - .0816*var(--w))}
.nd-room{--tower:radial-gradient(14% 30% at 75% 65%,#000 25%,transparent);--screen:radial-gradient(26% 26% at 50% 57%,#000 35%,transparent)}
${thingsAt("wide")}
.nd-spot,.nd-spot:is([data-thing=keyboard],[data-thing=mouse]){--led:20px}
.nd-room::after{background:linear-gradient(to bottom,#000 0%,transparent 22%),${deskEnds(14.4)},linear-gradient(to var(--far),#000 0%,transparent 12%)}
.nd-sign{left:35.6%;top:46.8%;width:28.4%;height:13.4%}
.nd-ways{order:0;margin:0}
.nd-strip{--side:max(0px,.5*var(--w) - 210px - var(--in));justify-self:end;width:min(420px,100% - var(--side));margin:0;margin-inline-end:var(--side)}
}
@media (prefers-reduced-motion:no-preference){
[data-on]>.nd-room>.nd-lamp{animation:nd-lights 1.7s step-end}
.nd-track{transition:opacity .5s 1.5s}
}
@keyframes nd-lights{0%{opacity:0;--lamp:var(--tower)}5%{opacity:.8}9%{opacity:0}15%{opacity:1}44%{opacity:1;--lamp:var(--tower),var(--screen)}76%{opacity:.35;--lamp:none}80%{opacity:0}84%{opacity:.75}90%{opacity:.4}94%{opacity:1}}
`;

/** What was photographed in the dark stands in the dark in every shop: one that
 *  picked a light page gets the same night there, and light words on it. In the
 *  look's own colours the night is the page. */
const NIGHT = `
[data-store-root]{--night:var(--bk-surface);--night-alt:var(--bk-surface-alt);--night-ink:var(--bk-ink);--night-mark:var(--bk-primary-text);--night-edge:var(--bk-button-edge)}
@supports (color:oklab(from red min(l,.2) a b)){[data-store-root]{--night:oklab(from var(--bk-surface) min(l,.17) a b);--night-alt:oklab(from var(--bk-surface-alt) min(l,.22) a b);--night-ink:oklab(from var(--bk-ink) max(l,.93) a b);--night-mark:oklab(from var(--bk-primary-text) max(l,.66) a b);--night-edge:oklab(from var(--bk-primary) max(l,.66) a b/clamp(0,(.33 - l)*99,1))}}
/* The light around a lit line. A black one, on a light page, gives none. */
[data-store-root]{--glow:color-mix(in srgb,var(--bk-primary-text) 62%,transparent)}
@supports (color:oklab(from red l a b)){[data-store-root]{--glow:oklab(from var(--bk-primary-text) l a b/clamp(0,(l - .3)*3,.62))}}
.nd-night{--bk-surface:var(--night);--bk-surface-alt:var(--night-alt);--bk-ink:var(--night-ink);--bk-ink-soft:color-mix(in srgb,var(--night-ink) 70%,var(--night));--bk-primary-text:var(--night-mark);--bk-button-edge:var(--night-edge)}`;

/** A shop's own photo, taken by day and mostly on white, would light the whole
 *  room up. Here it stands in a pool of light, and falls off to the page around
 *  it as far as the page is dark: on a light one nothing is seen of it. */
const LIT = '[data-photo-frame]:has(>img:not([src*="t2_nightdesk"]))';
const lit = (dark: number) => `oklab(from var(--bk-surface) 0 0 0/calc(1 - ${dark}*clamp(0,(.8 - l)*2,1)))`;
const POOL_OF_LIGHT = `radial-gradient(ellipse 84% 84% at 50% 46%,#000 8%,${lit(0.06)} 28%,${lit(0.19)} 44%,${lit(0.42)} 60%,${lit(0.66)} 78%,${lit(0.84)})`;
const pool = (box: string): string => `
@supports (color:oklab(from red l a b)){${box}{-webkit-mask-image:${POOL_OF_LIGHT};mask-image:${POOL_OF_LIGHT}}}`;
const POOL = pool(LIT);
/** So does its small twin in the cart, the order, the search and the picker. */
const SMALL_POOL = pool(`${SMALL_PHOTOS} img:not([src*="t2_nightdesk"])`);

/** Our example photos were all taken in one red light. They take the shop's own,
 *  or the one the shopper picked: only their hue changes, a grey or black main
 *  colour makes them black and white. The box has a ground of its own: over
 *  nothing, while a photo is on its way, the layer is a plain sheet of that
 *  colour. A copy of a photo that flies over the page reads the colour here
 *  (helpers/photo-light). */
const takesTheLight = (box: string): string => `
${box}{isolation:isolate;background-color:var(--bk-surface-alt);--photo-light:var(--bk-primary)}
${box}::after{content:"";position:absolute;inset:0;background:var(--bk-primary);mix-blend-mode:hue;pointer-events:none}`;

/** The product page's large photo. One with a ground of its own hangs on the dark
 *  wall like a screen, lit from behind, so the room it leaves free is lit too. The
 *  light comes from behind the middle of each edge: the stage cuts off nothing.
 *  One taken on white, in any shape, stays in its pool of light. */
const BEHIND = ["0 34px", "0 -34px", "34px 0", "-34px 0"].map((side) => `${side} 54px -30px var(--glow)`).join(",");
const BACKLIGHT = `
${STAGE_PHOTO} [data-photo-frame]{--asks-bright:1}
${STAGE_PHOTO} [data-photo-frame][data-ground="own"]:not([data-bright]){-webkit-mask-image:none;mask-image:none;box-shadow:${BEHIND}}`;

/** The one filled button of the opening, in the light the shopper picked. */
const WAY_IN = "background:var(--pick,var(--bk-primary));color:var(--on-pick,var(--bk-on-primary));outline:1.5px solid var(--pick,var(--night-edge));outline-offset:-1.5px";
/** A page whose builder has nothing to build with (one kind of product, or
 *  switched off). The button that leads there leaves, and the next one is it. */
const NO_DESK = "[data-store-root]:not(:has(#setup))";

/** The drawings; every section that uses one carries them (see paint.tsx). */
export const NIGHT_PARTS = `${behindHeader(".nd-open")}${NIGHT}${POOL}${takesTheLight(".nd-hue")}
.nd-cta{${WAY_IN}}
${NO_DESK} .nd-cta[href="#setup"]{display:none}
${NO_DESK} .nd-cta[href="#setup"]+a{${WAY_IN};min-height:56px;padding-inline:min(28px,6vw);font-weight:700;text-decoration:none}
.nd-beam{background:var(--bk-primary-text);box-shadow:0 0 28px 3px var(--glow)}
.nd-shade{background:linear-gradient(to top,var(--bk-surface) 0%,color-mix(in srgb,var(--bk-surface) 55%,transparent) 26%,transparent 52%)}
.nd-shade-top{background:linear-gradient(to bottom,color-mix(in srgb,var(--bk-surface) 88%,transparent) 0%,color-mix(in srgb,var(--bk-surface) 62%,transparent) 42%,transparent 72%)}
@keyframes nd-on{0%{opacity:0}8%{opacity:.55}13%{opacity:.08}24%{opacity:.8}30%{opacity:.35}52%{opacity:1}}
@keyframes nd-up{from{opacity:0;transform:translateY(26px)}}
@media (prefers-reduced-motion:no-preference){
.nd-on{animation:nd-on 1.5s linear both}
.nd-up{animation:nd-up .8s cubic-bezier(.2,.8,.2,1) .7s both}
@supports (animation-timeline:view()){
.nd-wall>:nth-child(n+3) .nd-photo{animation:nd-lit linear both;animation-timeline:view();animation-range:entry 0% entry 95%}
@keyframes nd-lit{from{filter:brightness(.25) saturate(.6)}}
}}
${SET}
${SMALL_TILE}
${WALL}${moreTileCss(".nd-wall", { ground: "color-mix(in srgb,var(--bk-ink) 8%,var(--bk-surface))", ink: "var(--bk-ink)", number: "var(--bk-primary-text)", pill: "var(--bk-primary)", pillInk: "var(--bk-on-primary)", corner: "0", pillCorner: "0" })}`;

/** The light a shopper picked on the desk (room.ts) in the place of the shop's
 *  main colour, for everything that is drawn in it, in any shade; the room and the
 *  cards, where they are shades of it, turn with it. On a bar filled with ink a
 *  button turns round, as one in a black shop does. */
const part = (percent: number, rest: string) => `color-mix(in srgb,var(--desk-light) ${percent}%,${rest})`;
const LIT_SHOP: Record<string, string> = {
  ...Object.fromEntries(SHADES.map((name) => [`--bk-${name}`, `var(--desk-${name})`])),
  "--bk-primary": "var(--desk-light)",
  "--bk-on-primary": "var(--desk-words)",
  "--bk-ink-on-primary": "var(--desk-words)",
  "--bk-secondary-on-primary": "var(--desk-words)",
  "--bk-surface-alt-on-primary": "var(--desk-words)",
  "--bk-primary-on-secondary": "var(--bk-words-on-secondary)",
  "--bk-primary-hover": part(90, "var(--bk-ink)"),
  "--bk-primary-active": part(82, "var(--bk-ink)"),
  "--bk-primary-soft": part(12, "transparent"),
  "--bk-primary-disabled": part(40, "transparent"),
  "--bk-focus-ring": part(50, "transparent"),
  "--bk-primary-text": "var(--desk-text)",
  "--bk-primary-display": "var(--desk-text)",
  "--bk-accent-display": "var(--desk-text)",
  "--bk-secondary-display": "var(--desk-text)",
  "--bk-chalk": "var(--desk-text)",
  "--bk-cloth": "var(--desk-light)",
  "--bk-on-cloth": "var(--desk-words)",
  "--bk-words-on-cloth": "var(--desk-words)",
  "--bk-primary-on-ink": "var(--bk-surface)",
  "--bk-button-on-ink": "var(--bk-surface)",
  "--bk-words-on-ink-button": "var(--bk-ink)",
  "--bk-button-edge": "transparent",
};
const ROOM = `
:root[data-desk-light] [data-store-root]{${Object.entries(LIT_SHOP).map(([name, value]) => `${name}:${value}!important`).join(";")}}
:root[data-desk-light=light] [data-store-root]{--bk-button-edge:var(--bk-ink-faint-solid)!important}`;

/** The rest of the page, only in a store that wears this look. */
export const NIGHT_CSS = `
[data-store-root]{--t2-name:clamp(34px,10vw,58px);--t2-own:1.15;--bk-letter:color-mix(in srgb,var(--bk-primary) 70%,transparent);--bk-letter-weight:700;--t2-letter-ground:none;--t2-corner:0px;--t2-button:0px;--t2-pick:0px;--t2-card:0px;--t2-tile:transparent;--t2-edge:color-mix(in srgb,var(--bk-ink) 32%,transparent);--t2-picked:var(--bk-ink);--t2-on-picked:var(--bk-surface);--t2-stage:0px;--t2-thumb:0px;--t2-bar:80px;--t2-gap:0px;--t2-name-gap:40px}
[data-store-root]{background:var(--bk-surface);color-scheme:var(--bk-scheme,dark)}
/* A main colour as dark as the room: its buttons keep an edge of light. */
[data-store-root] :is(a,button).bg-bk-primary:not(:focus-visible){outline:1.5px solid var(--bk-button-edge);outline-offset:-1.5px}
[data-section-type="pdp_gallery"] section{padding:0}
[data-section-type="pdp_gallery"] section>div{max-width:none;border-radius:0}
[data-gallery-thumbs]{padding-inline:16px}
[data-pdp-info-plain] h1{line-height:calc(1.1em + 4px);font-weight:700}
[data-pdp-info-plain]>div>bdi{font-size:clamp(28px,7vw,40px);line-height:max(36px,1.15em);font-weight:600;color:var(--bk-primary-text)}
[data-buy-button] button{box-shadow:0 0 44px color-mix(in srgb,var(--glow) 56%,transparent)}${ROOM}
${BOLD_AT_MOST}
${PRODUCT_PAGE_CSS}${POOL}${SMALL_POOL}${BACKLIGHT}${takesTheLight(`:is([data-gallery-stage],[data-gallery-large],${SMALL_PHOTOS}) :has(>img[src*="t2_nightdesk"])`)}
${OPEN_ORDER_FORM}
`;
