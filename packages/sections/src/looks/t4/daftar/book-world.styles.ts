import { titleLines, titleSize } from "../shell/title-size";
import { SKY } from "./tones";

// The city stands in front of the moon and the moon in front of the page, so
// the photo of the city has no sky of its own. On an upright phone or tablet
// the moon comes up where the photo's hills are low; on a wide screen, in the
// middle of the valley. Both rise once; scrolling lets the words sink toward
// them. A window nearly as tall as it is wide is not filled to its bottom,
// where the wide city would leave a sky with nothing in it.
// The sky begins under the words, whatever their length, and neither the city
// nor the moon rises out of it: on a short screen both stay lower.
// The button waits at the bottom of the first screen, also when a notice over
// the header pushes the page down. The basket bar comes up there too, so the
// button moves above it.
// On an upright tablet the words run from edge to edge, so they begin under
// the bookmark, which hangs lower once it carries a number.
export const BOOK_WORLD_CSS = `
.t4bw{--h:clamp(20rem,calc(100svh - 4rem),60rem);--hills:min(114.3vw,calc(var(--h)*.6));--moon:min(46vw,21rem);position:relative;isolation:isolate;overflow:hidden;overflow:clip;display:grid;grid-template-rows:auto minmax(0,1fr);min-height:var(--h);background:linear-gradient(${SKY},var(--bk-surface) 45%);color:var(--bk-ink)}
.t4bw-sky{grid-area:2/1;position:relative;min-height:calc(var(--moon) + 4rem)}
.t4bw-words{position:relative;z-index:1;padding:clamp(1rem,3.4svh,2.25rem) 1.25rem .5rem;display:grid;justify-items:start}
.t4bw-words h1{font-family:var(--bk-font-display);font-weight:900;font-size:${titleSize("clamp(3.1rem,17vw,6rem)", "89vw")};line-height:${titleLines(1.2)};text-wrap:balance}
.t4bw[data-latin] h1{font-size:${titleSize("clamp(2.8rem,15vw,5.5rem)", "89vw")};line-height:${titleLines(1.08)}}
.t4bw-words p{font-size:1.125rem;line-height:1.7;font-weight:500}
.t4bw-go{--off:calc(1.1rem + env(safe-area-inset-bottom,0px));grid-area:2/1;align-self:end;position:sticky;z-index:3;bottom:var(--off);margin:0 1.25rem var(--off);display:flex;align-items:center;justify-content:center;gap:.6rem;min-height:3.6rem;padding:.5rem 1.6rem;border-radius:9rem;line-height:1.35;text-align:center;text-wrap:balance;background:var(--bk-ink);color:var(--bk-surface);font-weight:800;font-size:1.125rem}
.t4bw-city,.t4bw-moon{position:absolute;pointer-events:none}
.t4bw-city{z-index:2;inset-inline:0;bottom:0;height:min(var(--hills),100%);animation:t4bw-up 1.1s cubic-bezier(.16,.84,.3,1) both}
.t4bw-city img{object-fit:cover;object-position:50% 0}
.t4bw-wide{display:none}
.t4bw-moon{z-index:1;width:var(--moon);aspect-ratio:1;left:52%;bottom:min(calc(var(--hills) - 35vw),calc(100% - var(--moon)));animation:t4bw-moon 1.9s .25s cubic-bezier(.16,.84,.3,1) both}
@keyframes t4bw-up{from{transform:translateY(9%)}}
@keyframes t4bw-moon{from{transform:translateY(105%)}}
@media (min-width:600px),(orientation:landscape){
.t4bw-words{padding-top:clamp(1rem,3svh,2.5rem);justify-items:center;text-align:center}
.t4bw .t4bw-words h1{font-size:${titleSize("14vw", "89vw", 2)};line-height:${titleLines(1.15)}}
.t4bw-words p{font-size:1.25rem}
.t4bw-go{--off:2rem;justify-self:center;padding-inline:2.4rem}
}
@media (min-width:600px) and (max-width:899px) and (orientation:portrait){.t4bw-words{padding-top:3.25rem}}
@media (min-width:900px){.t4bw{--h:clamp(20rem,min(100svh - 5rem,76vw),72rem)}}
@media (min-width:900px),(orientation:landscape){
.t4bw{--moon:min(19vw,34svh);--sunk:min(0px,50svh - 38.9vw,100% - 38.9vw)}
.t4bw .t4bw-words h1{font-size:${titleSize("clamp(3.4rem,min(9.6vw,17svh),11rem)", "94vw", 2)}}
.t4bw-tall{display:none}
.t4bw-wide{display:block}
.t4bw-city{height:auto;aspect-ratio:2400/934;bottom:var(--sunk)}
.t4bw-moon{left:50%;margin-left:calc(var(--moon)/-2);bottom:min(38.9vw*.56 + var(--sunk),100% - var(--moon))}
}
[data-store-root]:has([data-cart-bar]) .t4bw-go{bottom:calc(5.25rem + env(safe-area-inset-bottom,0px))}
@supports (animation-timeline:scroll()){@media (prefers-reduced-motion:no-preference){
.t4bw-words{animation:t4bw-away linear both;animation-timeline:scroll();animation-range:0 90svh}
@keyframes t4bw-away{to{transform:translateY(24svh)}}
}}
@media (prefers-reduced-motion:reduce){.t4bw-city,.t4bw-moon{animation:none}}
[data-bk-motion=reduce] :is(.t4bw-city,.t4bw-moon,.t4bw-words){animation:none}
`;
