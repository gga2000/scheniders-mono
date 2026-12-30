// =====================================================================
// A piece's own page: it hangs large from the rail under the header
// =====================================================================
// Its other photos hang beside it. A phone swipes along the rail and every
// hanger swings; a computer hangs them two to a row beside the words and the
// price. The sizes are paper tags on strings, and what the shop wrote about
// the piece is a sheet on the same clips as the photos.
//
// Everything is measured in the width of what hangs: `--w` for a garment on
// its hanger, `--pw` for a print or a sheet.
// =====================================================================

import { BEAM, CORNER, CUT_OUT, END, HOOK_SHADE, ON_PAPER, PAPER, rod, SHADE, shade, TILE, TOUCH, WALL } from "./brass";
import { lead } from "../title-face";

const P = ".t1s[data-piece-stage=rail]";
const CELL = `${P} .t1s-cell:nth-child(n)`;
const WORDS = `${P} .t1s-words`;
const TAGS = `${P} .t1s-ask .t1-opts`;
/** Every row of tags hangs from a rod of its own; a row that is not there lies
 *  outside the box. */
const RODS = [0, 1, 2, 3].map((row) => rod(`calc((var(--tall) + 1.5rem)*${row})`)).join();

export const STAGE = `
${P}{${SHADE};--peek:6.5rem;--t1-r:0;--t1-opt:var(--bk-surface-alt);--t1-on:var(--bk-primary);--t1-on-text:var(--bk-on-primary);--t1-sheet:var(--bk-surface);--rh:.5rem;--fall:1.75rem;${WALL}}
${P}[data-asks]{--peek:12rem}
${P} .t1s-photo{--sx:calc(var(--w)*.075);--sy:calc(var(--w)*.085);position:relative;z-index:1;flex:none;align-self:center;width:calc(var(--w)*.62);height:calc(var(--w)*1.4);margin-top:calc(var(--hook,.75rem) - var(--w)*.019);transform-origin:50% 1.9%}
${P} :is([data-print],[data-bare])>.t1s-photo{--w:var(--pw);width:var(--pw);height:calc(var(--pw)*1.41)}
${P} .t1s-cell>[data-clip]{inset:auto;top:calc(var(--hook,.75rem) + var(--pw)*.157);left:calc(50% - var(--pw)*.45);width:calc(var(--pw)*.9);height:calc(var(--pw)*1.2133);transform-origin:50% calc(var(--pw)*-.157)}
${P} .t1s-photos>dialog{background:${TILE} 0 0/56rem var(--bk-surface);background-blend-mode:hard-light}
[data-bk-scheme=dark] ${P} .t1s-photos>dialog{background-color:color-mix(in srgb,var(--bk-surface) 66%,var(--bk-ink))}
${P} .t1s-photos>dialog ${CUT_OUT}{filter:drop-shadow(1.8rem 2rem 1px ${shade(42)})}
${P} .t1s-price{font-family:var(--bk-font-display);font-weight:900}
${P} .t1s-price s{font-family:var(--bk-font-body)}
${P} :is(.t1s-saved,.t1s-left){color:var(--bk-danger)}
${P} .t1s-made{font-size:1rem;font-weight:500;line-height:1.6}
${WORDS}{--from:0px;--out:calc(50% - var(--pw)*.47);--in:clamp(1.25rem,calc(var(--pw)*.08),3rem);${ON_PAPER};--sx:calc(var(--pw)*.075);--sy:calc(var(--pw)*.085);position:relative;isolation:isolate;padding:calc(var(--from) + .75rem + var(--pw)*.156 + var(--in)*1.1) calc(var(--out) + var(--in)) calc(3rem + var(--in));background:${rod("calc(var(--from) + .75rem)")},${HOOK_SHADE("var(--from) + .75rem - var(--pw)*.019")}}
${WORDS}::before{content:"";position:absolute;inset:calc(var(--from) + .75rem + var(--pw)*.137) var(--out) 3rem;z-index:-1;background:${PAPER};box-shadow:var(--sx) var(--sy) 2px ${shade(40)}}
${WORDS}::after{content:"";position:absolute;top:calc(var(--from) + .75rem - var(--pw)*.019);left:calc(50% - var(--pw)*.5);width:var(--pw);aspect-ratio:1000/176;margin:0;background:url(/looks/t1/rail-clip.webp) 0 0/100% 100%;filter:${TOUCH}}
${WORDS} h2:not(.sr-only){font-size:clamp(1.75rem,8vw,2.5rem);font-weight:900;line-height:${lead(1.2)}}
${TAGS}{--tag:3.5rem;--tall:3.75rem;position:relative;align-items:start;grid-template-columns:repeat(auto-fill,minmax(var(--tag),1fr))!important;grid-auto-rows:minmax(var(--tall),auto);gap:1.5rem .5rem;padding-top:1.25rem}
${TAGS}:has(>:nth-child(6)){--tag:2.625rem}
${TAGS}[data-wide]{--tag:6.5rem;--tall:4.25rem}
${TAGS}::before{--rod:.3125rem;--fall:.375rem;content:"";position:absolute;inset:0 -1rem;background:${RODS};pointer-events:none}
${TAGS} .t1-opt{position:relative;isolation:isolate;min-height:var(--tall);padding:.875rem .125rem .25rem;background:none;font-family:var(--bk-font-display);font-size:min(1.375rem,calc((var(--tag) - .25rem)/(var(--chars,2)*.6)));font-weight:900;transform-origin:50% -1.125rem}
${TAGS}[data-wide] .t1-opt{padding-inline:.5rem;font-size:1.125rem;line-height:1.25}
${TAGS} .t1-opt::before{content:"";position:absolute;bottom:calc(100% - .75rem);left:50%;width:.4375rem;height:1.75rem;margin-left:-.21875rem;border:1.5px solid color-mix(in srgb,var(--bk-ink) 72%,var(--bk-surface));border-radius:.25rem;filter:drop-shadow(2px 2px .5px ${shade(40)})}
${TAGS} .t1-opt::after{content:"";position:absolute;inset:0;z-index:-1;background:radial-gradient(circle at 50% .625rem,transparent .1875rem,var(--t1-opt) .21875rem);clip-path:polygon(.75rem 0,calc(100% - .75rem) 0,100% .75rem,100% 100%,0 100%,0 .75rem);transition:background-color .15s}
${TAGS} .t1-opt[aria-pressed=true]{color:var(--t1-on-text)}
${TAGS} .t1-opt[aria-pressed=true]::after{background:radial-gradient(circle at 50% .625rem,transparent .1875rem,var(--t1-on) .21875rem)}
@media (prefers-reduced-motion:no-preference){
${P} .t1s-cell>*{rotate:calc(var(--sway,0deg)*var(--k,1))}
${P} .t1s-cell:nth-child(3n+2){--k:.84}
${P} .t1s-cell:nth-child(3n){--k:1.12}
${TAGS} .t1-opt[aria-pressed=true]{animation:t1r-tag .7s cubic-bezier(.3,.6,.4,1)}
}
@keyframes t1r-tag{0%{rotate:0deg}22%{rotate:9deg}48%{rotate:-5deg}72%{rotate:2.4deg}100%{rotate:0deg}}
@media (max-width:1023px){
${P} .t1s-photos{isolation:isolate;display:flex;flex-direction:column;height:calc(clamp(116vw,calc(100svh - var(--t1-promo,0px) - var(--top) - var(--bar) - var(--peek)),186vw) + var(--over,0px));padding-top:var(--over,0px);overflow:clip}
${P} .t1s-photos::before{content:"";position:absolute;inset:0;z-index:-1;background:${CORNER("38vw")}}
[data-bk-scheme=dark] ${P} .t1s-photos::before{${BEAM("38vw")}}
.t1s-over{flex:none;display:block;--fit-max:calc(min(3.75rem,8.4svh)/var(--rows));padding:.125rem 1rem .5rem;font-weight:900;line-height:${lead(1.16)}}
${P} .t1s-track{flex:1;min-height:0;height:auto;container-type:size;background:${rod(".75rem")}}
${P} .t1s-cell{--w:min(calc((100cqh - 1rem)/1.5),112cqw);--pw:min(calc((100cqh - 1rem)/1.5),84cqw);width:auto;padding:0;overflow:visible;scroll-snap-align:center}
${P} .t1s-cell[data-cut]{--half:calc(var(--w)*.31 + .625rem);width:calc(var(--half)*2)}
${P} .t1s-cell:is([data-print],[data-bare]){--half:calc(var(--pw)*.5 + .5rem);width:calc(var(--half)*2)}
${P} .t1s-cell:first-child{margin-inline-start:calc(50cqw - var(--half))}
${P} .t1s-cell:last-child{margin-inline-end:calc(50cqw - var(--half))}
${P}[class*="direction:rtl"] .t1s-cell:nth-child(1){z-index:3}
${P}[class*="direction:rtl"] .t1s-cell:nth-child(2){z-index:2}
${P}[class*="direction:rtl"] .t1s-cell:nth-child(3){z-index:1}
${P} .t1s-sign{display:none}
${P} .t1s-name{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
${P}[data-poster] .t1s-top{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:0 1rem}
${P}[data-poster] .t1s-price{flex-direction:row;align-items:baseline;font-size:1.875rem;line-height:1.4}
${P} .t1s-say{padding:.5rem 1rem 1.75rem}
${P} .t1s-ask{margin-top:0}
${WORDS}{--pw:min(calc((100vw - 2rem)/.94),36rem)}
${WORDS} .t1s-lead{font-size:clamp(1.25rem,5.6vw,1.75rem)}
}
@media (min-width:1024px){
${P}{--fall:2.25rem;isolation:isolate;overflow:clip}
${P}::before{content:"";position:absolute;inset:0 0 auto;z-index:-1;height:calc(var(--h) + var(--over,0px));background:${CORNER("17vw")}}
[data-bk-scheme=dark] ${P}::before{height:auto;inset:0;${BEAM("17vw")}}
.t1s-over{display:none}
${P} .t1s-side{align-items:stretch}
${CELL}{container-type:size;overflow:visible;padding:0;grid-column:auto;aspect-ratio:1/1.5;height:auto;background:${rod(".75rem")}}
${P} .t1s-cell>*{--w:min(calc((100cqh - 3rem)/1.5),104cqw);--pw:min(calc((100cqh - 3rem)/1.5),88cqw)}
${CELL}:nth-child(-n+2){aspect-ratio:auto;--hook:calc(var(--over,0px) + 1.25rem);height:calc(var(--h) + var(--over,0px));background:${rod("var(--hook)")}}
${CELL}:nth-child(odd)::after,${P} .t1s-photos:not([data-odd])+.t1s-words>:is(p,dl):nth-child(2)::before{${END(".75rem")}}
${CELL}:first-child::after{top:calc(var(--hook) - var(--rod,.5rem)*.35)}
${P}[class*="direction:rtl"]{--turn:none}
${CELL}:nth-child(-n+2)>*{--w:min(calc((100cqh - var(--over,0px) - 3.5rem)/1.5),104cqw);--pw:min(calc((100cqh - var(--over,0px) - 3.5rem)/1.5),88cqw)}
${P} .t1s-photos:not([data-odd]) .t1s-cell:only-child:nth-child(n){grid-column:1/-1}
${WORDS}{--room:calc((100vw - var(--panel))/2);--pw:min(var(--room)*.88,34rem)}
${P} .t1s-photos[data-odd]:has(.t1s-cell:only-child)+.t1s-words{--from:calc(var(--over,0px) + .5rem)}
${P} .t1s-photos[data-odd]+.t1s-words{display:block;align-self:start}
${WORDS} .t1s-lead{font-size:clamp(1.25rem,1.6vw,2rem)}
${P} .t1s-name{font-size:1rem;font-weight:900;line-height:${lead(1.1)}}
${P} .t1s-name>span:first-child{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
${P} .t1s-sign{--fit-max:min(5.4vw,11svh)}
${P} .t1s-price{margin-top:.5rem;font-size:clamp(1.75rem,2.4vw,3.25rem);line-height:1.3}
${P} .t1s-made{margin-top:.25rem;font-size:clamp(1rem,1.15vw,1.5rem)}
${P} .t1s-asks{margin-top:0}
${P} .t1s-notes{order:1;display:flex;flex-direction:column;justify-content:flex-end}
}
`;
