// =====================================================================
// The outfit look's one stylesheet
// =====================================================================
// Flat pink field, burgundy ink, square plates that touch, very large
// light type beside small medium text, and one tomato red square. The
// brand kit carries the colours, so a merchant's own palette repaints all
// of it. Printed once per page (React joins equal hrefs), by whichever of
// the look's pieces is on it; rules for the shared sections hang on
// `[data-store-root]`, so nothing leaks into the editor around the store.
// =====================================================================

import { FIT_CSS } from "../fit";

/** The self-hosted faces are declared from 400 up, but the files are
 *  variable from 200, so the light weight is set on the axis itself. */
const LIGHT = `font-weight:400;font-variation-settings:"wght" 230`;
const TOMATO = "var(--bk-accent,#d92b14)";
const ROOT = "[data-store-root]";

/** The room the look stands in. The files are maps of light, not colour
 *  (hard-light over the shop's own surface), so a merchant's palette paints
 *  the room too. */
const room = (file: "m" | "d", at: string) =>
  `background:var(--bk-surface) url(/looks/t1/outfit-room-${file}.webp) ${at}/cover;background-blend-mode:hard-light`;

/** A page that opens on the builder: the header lies over it. */
const HOME = `${ROOT}:has(>main>div:first-child [data-outfit-builder][data-lead])`;

const BUILDER = `
.t1o-builder{--top:3.5rem;--bar:4.5rem;--line:.86;position:relative;isolation:isolate;display:flex;flex-direction:column;height:calc(100svh - var(--t1o-promo,0px) - var(--top));min-height:30rem;overflow:clip;color:var(--bk-ink);${room("m", "50% 100%")}}
.t1o-stage{position:relative;flex:1;min-height:0;display:flex;flex-direction:column}
.t1o-poster{flex:none;font-weight:900;color:${TOMATO};text-align:center;padding-top:.25rem}
.t1o-poster .fit{line-height:var(--line)}
.t1o-poster-lines{display:block;padding-inline:.5rem}
.t1o-poster-stack{display:none}
.t1o-figure{position:relative;flex:1;min-height:0;container-type:size;margin-top:-5.5vw}
.t1o-strips{--W:min(calc(100cqh / 1.795),92cqw);--P:calc(50cqw + var(--W) * .29 - 1rem);position:absolute;inset:auto 0 0}
.t1o-floor{position:absolute;inset:auto 0 -1.5%;margin-inline:auto;width:calc(var(--W) * .9);height:9%;border-radius:50%;background:radial-gradient(closest-side,color-mix(in srgb,var(--bk-ink) 46%,transparent),transparent)}
.t1o-strip{position:relative;z-index:calc(4 - var(--row));display:flex;min-width:0;height:calc(var(--W) * var(--r));overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;overscroll-behavior-x:contain;scrollbar-width:none;user-select:none;-webkit-user-select:none}
.t1o-strip::-webkit-scrollbar,.t1o-thumbs::-webkit-scrollbar{display:none}
.t1o-strip[data-strip="1"]{margin-top:calc(var(--W) * -.27)}
.t1o-strip[data-strip="2"]{margin-top:calc(var(--W) * -.235)}
.t1o-ghosts{flex:none;width:calc((100% - var(--P)) / 2);display:flex;overflow:hidden;cursor:pointer}
.t1o-ghosts[data-side=before]{justify-content:flex-end}
.t1o-plate{--k:.8;position:relative;display:block;flex:none;width:var(--P);height:100%}
.t1o-live{scroll-snap-align:center}
.t1o-live:focus-visible{outline:3px solid var(--bk-ink);outline-offset:-6px}
[data-strip="1"] .t1o-plate{--k:1}
[data-strip="2"] .t1o-plate{--k:.6}
[data-shape=figure] .t1o-plate img{inset:0 auto auto 50%!important;width:calc(var(--W) * var(--k))!important;max-width:none;height:calc(var(--W) * var(--k))!important;translate:-50% 0}
.t1o-panel{position:relative;flex:none}
.t1o-rows{display:grid;grid-template-columns:repeat(var(--rows),minmax(0,1fr));height:5.25rem;padding-inline:.375rem}
.t1o-row{position:relative;min-width:0;padding:.375rem .5rem 0}
.t1o-who{display:flex;flex-direction:column}
.t1o-name{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-size:.8125rem;font-weight:500;line-height:1.4}
.t1o-price{font-size:1.125rem;font-weight:800;line-height:1.5}
.t1o-price small{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.t1o-cost{display:flex;align-items:center;justify-content:space-between}
.t1o-next{display:flex}
.t1o-next::after{content:"";position:absolute;inset:0}
.t1o-sizes{display:none}
.t1o-next:focus-visible::after,.t1o-name:focus-visible{outline:3px solid var(--bk-ink);outline-offset:-3px}
.t1o-thumbs{display:none}
.t1o-bar{display:flex;height:var(--bar)}
.t1o-shuffle{flex:none;display:grid;place-items:center;width:4.25rem;background:var(--bk-ink);color:var(--bk-surface)}
.t1o-shuffle span{display:block;transition:transform .7s cubic-bezier(.3,1.4,.5,1)}
.t1o-add{flex:1;min-width:0;min-height:4.5rem;width:100%;display:flex;align-items:center;justify-content:space-between;gap:.75rem;padding-inline:1.25rem 1rem;background:${TOMATO};color:#fff;font-size:clamp(.9375rem,4.2vw,1.1875rem);font-weight:800;line-height:1.3;text-align:start;text-wrap:balance;transition:background-color .15s}
.t1o-add:hover{background:color-mix(in srgb,${TOMATO} 88%,black)}
.t1o-add:focus-visible,.t1o-shuffle:focus-visible{outline:3px solid var(--bk-surface);outline-offset:-7px}
.t1o-total{flex:none;font-size:clamp(1.5rem,7.2vw,2rem);line-height:1;font-weight:900}
.t1o-total small{font-size:.5em}
[data-shape=board]{--line:1.26;height:auto;min-height:0}
[data-shape=board] .t1o-figure{flex:none;container-type:normal;margin-top:0}
[data-shape=board] .t1o-strips{position:relative;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));height:min(100vw,calc(100svh - 21rem));min-height:20rem}
[data-outfit-builder="1"] .t1o-strips{grid-template-columns:minmax(0,1fr);height:min(112vw,calc(100svh - 21rem))}
[data-outfit-builder="3"][data-shape=board] .t1o-strips{grid-template:repeat(2,minmax(0,1fr))/minmax(0,3fr) minmax(0,2fr);height:min(112vw,calc(100svh - 21rem))}
[data-outfit-builder="3"][data-shape=board] [data-strip="0"]{grid-row:1/-1}
[data-shape=board] .t1o-strip{height:auto;margin:0}
[data-shape=board] .t1o-plate{width:100%;overflow:clip}
[data-shape=board] [data-many] .t1o-plate{width:calc(100% - 1rem)}
[data-shape=board] .t1o-ghosts{width:0}
[data-shape=board] [data-side=after]{width:1rem}
[data-shape=board] .t1o-live{scroll-snap-align:start}
@media (prefers-reduced-motion:no-preference){
.t1o-strip{animation:t1o-in 1s linear(0,.32 9%,.78 20%,1.03 31%,1.06 38%,1.02 52%,.995 66%,1) backwards;animation-delay:calc(var(--row) * 90ms)}
[data-strip="0"]{--from:0,-14%}
[data-strip="1"]{--from:20%,0}
[data-strip="2"]{--from:-20%,0}
[data-shape=board] .t1o-strip{--from:0,8%}
.t1o-name{animation:t1o-name .35s cubic-bezier(.2,.7,.2,1)}
}
@media (prefers-reduced-motion:reduce){.t1o-shuffle span{transition:none}}
@keyframes t1o-in{from{transform:translate(var(--from,20%,0))}}
@keyframes t1o-name{from{transform:translateY(40%);opacity:0}}
@media (min-width:1024px){
.t1o-builder,[data-shape=board]{--top:4.5rem;--bar:5.25rem;--panel:clamp(21.25rem,29vw,32.5rem);--h:clamp(30rem,calc(100svh - var(--t1o-promo,0px) - var(--top)),80rem);display:grid;grid-template:minmax(0,1fr)/var(--panel) minmax(0,1fr);height:var(--h);background:none}
.t1o-stage{grid-area:1/2;overflow:clip;${room("d", "50% 60%")}}
.t1o-poster{position:absolute;inset:0;display:grid;align-content:center;padding:0 0 1.5rem}
.t1o-poster-lines{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.t1o-poster-stack{display:grid;--fit-max:calc((var(--h) - 1rem) / var(--stack) / var(--line))}
.t1o-figure{position:absolute;inset:1.75rem 0 1rem;margin:0}
.t1o-strips{--P:100cqw}
.t1o-panel{--row-h:calc((var(--h) - var(--bar) - var(--lay,0px)) / var(--rows));--t:min(calc((var(--panel) - 5.5rem) / 4),calc(var(--row-h) - 4.25rem));grid-area:1/1;display:flex;flex-direction:column;padding-top:var(--lay,0px);background:var(--bk-surface-alt)}
.t1o-rows{flex:1;min-height:0;height:auto;padding:0;grid-template:repeat(var(--rows),minmax(0,1fr))/minmax(0,1fr)}
.t1o-row{display:flex;flex-direction:column;justify-content:center;gap:.625rem;padding:0 2rem}
.t1o-row+.t1o-row{border-top:1px solid var(--bk-divider)}
.t1o-who{flex-direction:row;align-items:baseline;justify-content:space-between;gap:1rem}
.t1o-name{display:block;white-space:nowrap;text-overflow:ellipsis;font-size:clamp(1.0625rem,1.35vw,1.375rem);font-weight:700}
.t1o-name:hover{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:.3em}
.t1o-price{font-size:clamp(1rem,1.2vw,1.1875rem);font-weight:500}
.t1o-price small{position:static;width:auto;height:auto;clip-path:none}
.t1o-cost{display:contents}
.t1o-next{display:none}
.t1o-sizes{display:flex;flex-wrap:wrap;gap:0 .75rem;height:1.5em;overflow:hidden;font-size:1rem}
.t1o-row:has(.t1o-sizes) .t1o-name{font-size:clamp(1.25rem,1.9vw,2rem)}
.t1o-thumbs{position:relative;display:grid;grid-auto-flow:column;grid-auto-columns:var(--t);justify-content:start;gap:.5rem;overflow-x:auto;scrollbar-width:none}
.t1o-thumbs button{position:relative;aspect-ratio:1;overflow:hidden;background:var(--bk-surface);transition:background-color .2s}
.t1o-thumbs button::after{content:"";position:absolute;inset:auto 0 0;height:4px;background:${TOMATO};transform:scaleX(0);transition:transform .35s cubic-bezier(.2,.7,.2,1)}
.t1o-thumbs button:hover,.t1o-thumbs [aria-pressed=true]{background:color-mix(in srgb,var(--bk-surface-alt) 25%,#fff)}
.t1o-thumbs [aria-pressed=true]::after{transform:none}
.t1o-thumbs button:focus-visible{outline:3px solid var(--bk-ink);outline-offset:-3px}
.t1o-add{min-height:5.25rem;padding-inline:clamp(1.25rem,1.7vw,2rem) clamp(.875rem,1.2vw,1.25rem);font-size:clamp(1rem,1.25vw,1.375rem)}
.t1o-total{font-size:clamp(1.5rem,2vw,2.375rem)}
.t1o-shuffle{width:clamp(4.25rem,5.6vw,6rem)}
[data-shape=board] .t1o-stage{display:flex}
[data-shape=board] .t1o-poster{position:relative;display:block;padding:var(--lay,0px) 0 0;--fit-max:calc(var(--h) * .26)}
[data-shape=board] .t1o-poster-lines{position:static;width:auto;height:auto;clip-path:none;padding-inline:1.5rem}
[data-shape=board] .t1o-poster-stack{display:none}
[data-shape=board] .t1o-figure{position:relative;inset:auto;flex:1;min-height:0;margin-top:-.75vw}
[data-shape=board] .t1o-strips{position:absolute;inset:0;height:auto!important;min-height:0;grid-template:minmax(0,1fr)/repeat(var(--rows),minmax(0,1fr))!important}
[data-shape=board] [data-strip="0"]{grid-row:auto!important}
[data-outfit-builder="1"] .t1o-stage{flex-direction:row}
[data-outfit-builder="1"] .t1o-poster{--line:1;--fit-max:calc((var(--h) - var(--lay,0px)) / var(--stack) / var(--line));flex:1;min-width:0;display:grid;align-content:center;padding:0 1rem}
[data-outfit-builder="1"] .t1o-poster-lines{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
[data-outfit-builder="1"] .t1o-poster-stack{display:grid}
[data-outfit-builder="1"] .t1o-figure{flex:none;width:min(52%,calc(var(--h) * .8));margin:0}
[data-outfit-builder="1"] .t1o-row{justify-content:flex-end;padding-bottom:2rem}
[data-outfit-builder="1"] .t1o-who{flex-direction:column;gap:.25rem}
[data-outfit-builder="1"] .t1o-name{font-size:clamp(1.5rem,2.4vw,2.5rem);white-space:normal;line-height:1.35}
}
`;

const SHEET = `
.t1o-sheet{border-radius:0!important}
.t1o-sheet>div{direction:ltr}
.t1o-sheet h2{font-size:1.75rem!important;line-height:1.4;${LIGHT}}
.t1o-pick{display:flex;gap:.875rem;padding-block:.875rem;border-top:1px solid var(--bk-divider)}
.t1o-opts{display:flex;flex-wrap:wrap;margin-top:.625rem;padding:1px 1px 0 0}
.t1o-opts[data-want]{outline:3px solid ${TOMATO};outline-offset:3px}
.t1o-opt{display:inline-flex;align-items:center;justify-content:center;gap:.5rem;min-width:3rem;min-height:2.875rem;margin:-1px;margin-block:0 -1px;padding-inline:.75rem;border:1px solid var(--bk-ink);font-size:.9375rem;font-weight:500}
.t1o-opt i{width:1rem;height:1rem;box-shadow:inset 0 0 0 1px rgb(0 0 0/.18)}
.t1o-opt[aria-pressed=true]{background:var(--bk-ink);color:var(--bk-surface);z-index:1}
.t1o-opt:disabled{color:var(--bk-ink-faint);background:linear-gradient(to top right,transparent calc(50% - 1px),${TOMATO} calc(50% - 1px),${TOMATO} calc(50% + .5px),transparent calc(50% + .5px))}
.t1o-opt:focus-visible{outline:3px solid ${TOMATO};outline-offset:-1px;z-index:2}
@media (min-width:1024px){
.t1o-sheet{margin:0 0 0 auto;width:30rem;height:100dvh;max-height:none}
.t1o-sheet-rtl{margin:0 auto 0 0}
.t1o-sheet>div{padding:1.5rem 2rem}
.t1o-sheet .t1o-add{min-height:4.5rem}
.t1o-sheet .t1o-total{font-size:2rem}
}
`;

const GRID = `
section:has(>.t1o-box){padding-inline:0}
.t1o-box>[data-catalog-grid]>:first-child:not(.t1o-grid),.t1o-box [data-catalog-grid]>:first-child:not(.t1o-grid){padding-inline:1rem}
.t1o-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:13.6vw;grid-auto-flow:dense}
.t1o-grid>*{grid-row:span 5}
.t1o-card{display:flex;flex-direction:column;min-width:0;height:100%}
.t1o-card-photo{position:relative;flex:1;min-height:0;overflow:hidden;background:var(--bk-surface-alt)}
.t1o-card-photo img{transition:transform .6s cubic-bezier(.2,.7,.2,1)}
.t1o-card-photo[data-cut] img{object-fit:contain;padding:2%}
.t1o-card:hover .t1o-card-photo img{transform:scale(1.04)}
.t1o-card:focus-visible{outline:3px solid var(--bk-ink);outline-offset:-4px}
.t1o-card-text{flex:none;padding:.5rem .75rem .875rem;font-size:.8125rem;font-weight:500;line-height:1.5}
.t1o-card-line{display:flex;align-items:baseline;justify-content:space-between;gap:.625rem}
.t1o-card-meta{display:flex;align-items:center;justify-content:space-between;gap:.5rem;min-height:1.25rem;font-weight:400}
.t1o-card-meta s{text-decoration-color:${TOMATO};text-decoration-thickness:2px;color:var(--bk-ink-soft)}
.t1o-out{background:var(--bk-ink);color:var(--bk-surface);padding:.125rem .5rem}
@media (max-width:767px){
.t1o-grid>:nth-child(odd){grid-column:1}
.t1o-grid>:nth-child(even){grid-column:2}
.t1o-grid>:nth-child(4n+1),.t1o-grid>:nth-child(4n),.t1o-grid>:nth-child(even):nth-last-child(2){grid-row:span 6}
.t1o-grid>:nth-child(odd):last-child{grid-column:1/-1;grid-row:span 8}
.t1o-grid:has(>:nth-child(2):last-child)>*{grid-row:span 6}
}
@media (min-width:768px){
.t1o-grid{grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:6.1vw}
.t1o-grid>:nth-child(4n+1){grid-column:1}.t1o-grid>:nth-child(4n+2){grid-column:2}.t1o-grid>:nth-child(4n+3){grid-column:3}.t1o-grid>:nth-child(4n){grid-column:4}
.t1o-grid>:nth-child(8n+1),.t1o-grid>:nth-child(8n+3),.t1o-grid>:nth-child(8n+6),.t1o-grid>:nth-child(8n),.t1o-grid:has(>:nth-child(4):last-child)>*{grid-row:span 6}
.t1o-grid:has(>:nth-child(3):last-child){grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:7.4vw}
.t1o-grid:has(>:nth-child(2):last-child){grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:9vw}
.t1o-grid:has(>:nth-child(3):last-child)>*,.t1o-grid:has(>:nth-child(2):last-child)>*{grid-row:span 6}
.t1o-grid:has(>:only-child){grid-template-columns:minmax(0,40rem);justify-content:center}
.t1o-card-text{padding:.75rem 1rem 1.25rem;font-size:.9375rem}
}
.t1o-head{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:.25rem 1.5rem;padding:0 1rem 1rem}
.t1o-big{font-size:clamp(3rem,14vw,4rem);line-height:1.15;text-wrap:balance;${LIGHT}}
@media (min-width:768px){.t1o-head{padding:0 2rem 1.5rem}.t1o-big{font-size:clamp(4rem,7.4vw,8rem)}}
`;

const BANDS = `
.t1o-line{display:flex;align-items:stretch;justify-content:space-between;color:var(--bk-ink)}
.t1o-line-name{flex:1;min-width:0;display:flex;align-items:center;gap:.75rem;padding-inline:1rem;font-size:clamp(1.5rem,calc(104vw / var(--len)),3.5rem);line-height:1.2;${LIGHT};transition:padding .35s cubic-bezier(.2,.7,.2,1)}
.t1o-line-name span{min-width:0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;padding-block:.1em .2em}
.t1o-line-name small{align-self:flex-start;margin-top:1.75rem;font-size:.875rem;font-weight:500;font-variation-settings:normal}
.t1o-line-photo{position:relative;flex:none;width:7rem;height:7rem;overflow:hidden}
.t1o-line:hover .t1o-line-name{padding-inline-start:2.5rem}
.t1o-line:focus-visible{outline:3px solid var(--bk-ink);outline-offset:-4px}
.t1o-scene{display:grid;background:var(--bk-secondary);color:var(--bk-on-secondary)}
.t1o-scene-photo{position:relative;aspect-ratio:3/4;overflow:hidden}
.t1o-scene-text{display:flex;flex-direction:column;justify-content:space-between;gap:2rem;padding:1.5rem 1rem 0}
.t1o-scene-row{display:flex;align-items:center;gap:.875rem;min-height:4.5rem;border-top:1px solid color-mix(in srgb,currentColor 28%,transparent);font-size:.9375rem;font-weight:500}
.t1o-scene-go{display:flex;align-items:center;justify-content:space-between;min-height:4rem;margin-inline:-1rem;padding-inline:1rem;background:var(--bk-surface);color:var(--bk-ink);font-weight:500}
.t1o-scene-go:focus-visible,.t1o-scene-row:focus-visible{outline:3px solid ${TOMATO};outline-offset:-4px}
@media (min-width:1024px){
.t1o-line-name{padding-inline:2rem;font-size:clamp(3rem,calc(150vw / var(--len)),8rem)}
.t1o-line-name small{margin-top:3rem;font-size:1rem}
.t1o-line{justify-content:flex-start;align-items:center;gap:1rem;border-top:1px solid var(--bk-divider)}
.t1o-line-name{flex:0 1 auto;padding-inline:2rem 0}
.t1o-line-photo{width:13vw;height:13vw}
.t1o-line-photo img{transition:transform .6s cubic-bezier(.2,.7,.2,1)}
.t1o-line:hover .t1o-line-photo img{transform:scale(1.05)}
.t1o-scene{grid-template-columns:minmax(0,41fr) minmax(0,59fr)}
.t1o-scene-photo{order:2;aspect-ratio:auto;height:min(100svh,62rem);min-height:40rem}
.t1o-scene-text{padding:2rem 2rem 0}
.t1o-scene-text .t1o-big{margin-top:auto;font-size:clamp(4rem,min(11vw,calc(76vw / var(--len))),13rem);line-height:1.25}
.t1o-scene-go{min-height:5.5rem;margin-inline:-2rem;padding-inline:2rem;font-size:1.25rem}
}
`;

const CHROME = `
.t1o-header{position:relative;z-index:40;width:100%;color:var(--bk-ink);padding-top:env(safe-area-inset-top,0px)}
.t1o-header::before{content:"";position:absolute;inset:0;background:var(--bk-surface)}
.t1o-header-row{position:relative;z-index:30;display:flex;align-items:center;justify-content:space-between;gap:.5rem;height:3.5rem;padding-inline:1rem .375rem}
.t1o-header-lead{display:flex;align-items:center;min-width:0}
.t1o-word{display:flex;align-items:center;gap:.625rem;min-width:2.75rem;min-height:2.75rem;font-size:1.875rem;font-weight:900;line-height:1.3}
.t1o-word span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.t1o-tools{display:flex;flex:none;align-items:center}
.t1o-ic{position:relative;display:inline-grid;place-items:center;min-width:2.75rem;height:2.75rem}
.t1o-lang{padding-inline:.5rem;font-size:.9375rem;font-weight:700}
.t1o-ic:focus-visible,.t1o-word:focus-visible,.t1o-nav a:focus-visible{outline:3px solid currentColor;outline-offset:-3px}
.t1o-count{position:absolute;top:.0625rem;inset-inline-start:.0625rem;min-width:1.25rem;height:1.25rem;padding-inline:.25rem;background:${TOMATO};color:#fff;font-size:.75rem;font-weight:800;line-height:1.25rem;text-align:center;transition:transform .3s cubic-bezier(.3,1.6,.5,1)}
.t1o-count[data-bump=true]{transform:scale(1.35)}
.t1o-nav{display:none}
.t1o-header[data-open]{color:var(--bk-surface)}
.t1o-header[data-open]::before{background:var(--bk-ink)!important;animation:none!important}
.t1o-menu{background:var(--bk-ink);color:var(--bk-surface);padding-bottom:env(safe-area-inset-bottom,0px)}
.t1o-menu a:focus-visible,.t1o-menu button:focus-visible{outline:3px solid currentColor;outline-offset:-4px}
.t1o-menu .t1-menu-rooms a{gap:1rem;padding-inline-start:1rem;border-top:1px solid color-mix(in srgb,currentColor 26%,transparent)}
.t1o-menu .t1-menu-word{font-size:clamp(2rem,10.5vw,2.75rem);font-weight:900;line-height:1.35}
.t1o-menu .t1-menu-photo{width:6rem;height:6rem;background:var(--bk-surface)}
.t1o-menu .t1-menu-links{padding:1rem 0;border-top:1px solid color-mix(in srgb,currentColor 26%,transparent)}
.t1o-menu .t1-menu-links a{min-height:3rem;padding-inline:1rem;font-size:1.1875rem;font-weight:500}
.t1o-menu .t1-menu-links .font-bk-display{min-height:4.5rem;font-size:2.5rem;font-weight:900}
.t1o-menu .t1-menu-end{gap:0 1.5rem;padding:0 1rem 1rem;font-weight:700}
.t1o-menu .t1-menu-end :is(a,button){gap:.5rem;min-height:3rem}
${HOME}{--t1o-over:3.5rem}
${HOME}>[data-section-type=site_header]{margin-bottom:-3.5rem}
${HOME} .t1o-builder[data-lead]{--top:0px;padding-top:3.5rem}
@supports (animation-timeline:scroll()){
${HOME} .t1o-header::before{animation:t1o-solid linear both;animation-timeline:scroll(root);animation-range:0 5rem}
}
@keyframes t1o-solid{from{opacity:0}}
${ROOT}:has(>[data-section-type=announcement_bar]){--t1o-promo:2rem}
@media (min-width:1024px){
.t1o-header-row{height:4.5rem;padding-inline:2rem 1.25rem}
.t1o-word{font-size:2.25rem;flex:none;max-width:16rem}
.t1o-nav{display:flex;flex-wrap:wrap;overflow:hidden;height:2.75rem;gap:0 1.75rem;margin-inline-start:2.25rem;font-size:1rem;font-weight:500}
.t1o-nav a{display:inline-flex;align-items:center;height:2.75rem}
.t1o-nav a:hover{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:.4em}
.t1o-tools{gap:.25rem}
.t1o-menu .t1-menu-rooms{grid-template-columns:repeat(auto-fit,minmax(min(100%,22rem),1fr))}
.t1o-menu .t1-menu-rooms a{padding-inline-start:2rem}
.t1o-menu .t1-menu-photo{width:9rem;height:9rem}
.t1o-menu .t1-menu-links{padding:1.5rem 0}
.t1o-menu .t1-menu-links a{padding-inline:2rem}
.t1o-menu .t1-menu-end{padding:0 2rem 1.5rem}
${HOME}{--t1o-over:4.5rem}
${HOME}>[data-section-type=site_header]{margin-bottom:-4.5rem}
${HOME} .t1o-builder[data-lead]{--top:0px;--lay:4.5rem;padding-top:0}
${HOME} .t1o-header-lead{width:calc(clamp(21.25rem,29vw,32.5rem) - 3.5rem)}
${ROOT}:has(>[data-section-type=announcement_bar]){--t1o-promo:1.75rem}
}
.t1o-footer{background:var(--bk-secondary);color:var(--bk-on-secondary);overflow:hidden}
.t1o-footer a{display:flex;width:fit-content;min-width:2.75rem;align-items:center;min-height:2.75rem;gap:.5rem}
.t1o-footer a:hover{text-decoration:underline;text-underline-offset:.35em}
.t1o-footer a:focus-visible{outline:3px solid currentColor;outline-offset:2px}
.t1o-footer-word{display:block;font-size:min(var(--size),21rem);padding:.35em 1rem .25em;white-space:nowrap;line-height:1.1;${LIGHT}}
.t1o-footer-cols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1.75rem 1rem;padding:0 1rem 2rem;font-size:.9375rem}
.t1o-footer-cols h2{font-weight:700;font-size:.9375rem}
.t1o-footer-reach{grid-column:1/-1}
.t1o-footer-reach a{display:flex;font-size:1.5rem;min-height:3.25rem;${LIGHT}}
.t1o-footer-end{display:flex;flex-wrap:wrap;justify-content:space-between;gap:.5rem 2rem;padding:1rem 1rem calc(6rem + env(safe-area-inset-bottom,0px));font-size:.8125rem}
@media (min-width:1024px){
.t1o-footer-cols{grid-template-columns:2fr repeat(var(--cols,3),1fr);padding:1rem 2rem 3rem}
.t1o-footer-reach{grid-column:auto}
.t1o-footer-reach a{font-size:2rem}
.t1o-footer-word{padding-inline:2rem;font-size:min(var(--size),15rem)}
.t1o-footer-end{padding:1rem 2rem 2rem}
}
`;

/** The shared sections in the look's clothes: product, cart, checkout,
 *  search, thank-you, tracking and the policy pages. */
const SHARED = `
${ROOT}{--t1o-ink:var(--bk-ink);--t1o-field:var(--bk-surface);--bk-radius-pill:0px!important;--bk-divider:color-mix(in srgb,var(--bk-ink) 38%,transparent)!important}
${ROOT} [aria-current=step]{background:var(--bk-ink)!important;color:var(--bk-surface)!important}
${ROOT} .rounded-full,${ROOT} [class*="rounded-["],${ROOT} .rounded-2xl,${ROOT} .rounded-xl,${ROOT} .rounded-bk-pill{border-radius:0!important}
${ROOT} :is(h1,h2).font-black,${ROOT} h1.text-bk-h1,${ROOT} .font-bk-display.text-3xl,${ROOT} [data-section-type=order_confirmation] h1{${LIGHT}}
${ROOT} [data-section-type=announcement_bar]>div{background:var(--bk-ink)!important;color:var(--bk-surface)!important;border:0!important}
${ROOT} [data-section-type=announcement_bar] .font-label{font-family:var(--bk-font-body);font-size:.8125rem;font-weight:500;letter-spacing:0;text-transform:none}
${ROOT} [data-section-id=__default_promo_bar__] .animate-marquee{display:flex;justify-content:center;animation:none}
${ROOT} [data-section-id=__default_promo_bar__] .animate-marquee>span+span,${ROOT} [data-section-id=__default_promo_bar__] .animate-marquee>span>span:last-child>[aria-hidden]{display:none}
${ROOT} [data-section-type=product_grid] a[data-i18n-field=see_all_label_i18n]{background:var(--bk-ink)!important;color:var(--bk-surface)!important;min-height:3.5rem;padding-inline:2rem}
${ROOT} [data-section-type=product_grid] a[data-i18n-field=see_all_label_i18n] span{text-decoration:none}
${ROOT} [data-section-type=pdp_gallery] section>div{gap:0;padding-inline:0}
${ROOT} [data-section-type=pdp_gallery] .snap-center{width:78%;border:0!important;scroll-snap-align:start}
${ROOT} [data-section-type=pdp_gallery] .snap-center:only-child{width:100%}
${ROOT} [data-pdp-info-plain] h1{font-size:clamp(2.75rem,12vw,3.5rem);line-height:1.2}
${ROOT} [data-pdp-info-plain] bdi{font-size:1.5rem;font-weight:500}
/* The page's lazy wrapper would keep the buy bar inside its own section. */
${ROOT} div:has(>[data-section-type=pdp_add_to_cart]){content-visibility:visible!important}
${ROOT} [data-specs-folded]{background:transparent!important;border-width:1px 0 0!important;border-color:var(--bk-ink)!important;padding-inline:0}
@media (max-width:1023px){
${ROOT} [data-section-type=pdp_gallery]>section{padding:0}
}
@media (min-width:1024px){
/* The button in the column stays close by, and the outfit under it has its own. */
${ROOT} [data-section-type=pdp_add_to_cart] .fixed{display:none}
:is(${ROOT},${ROOT} *):has(>div>[data-section-type=pdp_gallery]){display:grid;grid-template-columns:minmax(0,59fr) minmax(0,41fr);align-items:start}
:is(${ROOT},${ROOT} *):has(>div>[data-section-type=pdp_gallery])>*{grid-column:1/-1;min-width:0}
:is(${ROOT},${ROOT} *):has(>div>[data-section-type=pdp_gallery])>div:has(>[data-section-type=pdp_gallery]){grid-column:1;grid-row:span 7}
:is(${ROOT},${ROOT} *):has(>div>[data-section-type=pdp_gallery])>div:has(>:is([data-section-type=pdp_info_block],[data-section-type=pdp_variants],[data-section-type=pdp_add_to_cart],[data-section-type=piece_words],[data-section-type=product_attributes],[data-section-type=accordion_richtext])){grid-column:2;padding-inline:1rem}
:is(${ROOT},${ROOT} *):has(>div>[data-section-type=pdp_gallery])>div:has(>:is([data-section-type=pdp_variants],[data-section-type=pdp_add_to_cart])){padding-inline:2rem}
${ROOT} [data-section-type=piece_words]>section{padding-inline:1rem}
${ROOT} [data-section-type=pdp_gallery]>section{padding:0}
${ROOT} [data-pdp-info-plain] h1{font-size:clamp(3rem,4.6vw,5rem)}
}
`;

const CSS = [FIT_CSS, BUILDER, SHEET, GRID, BANDS, CHROME, SHARED].join("").replace(/\n/g, "");

export function OutfitStyle() {
  return (
    <style href="bk-t1_outfit" precedence="bk-sections">
      {CSS}
    </style>
  );
}
