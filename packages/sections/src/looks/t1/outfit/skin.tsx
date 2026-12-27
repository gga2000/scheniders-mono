// =====================================================================
// The outfit look's one stylesheet
// =====================================================================
// Flat pink field, burgundy ink, square plates that touch, very large
// light type beside small medium text, and one tomato red square. The
// brand kit carries the colours, so a merchant's own palette repaints all
// of it. Printed once per page (React joins equal hrefs), by whichever of
// the look's pieces is on it; rules for the shared sections hang on a
// store that wears this look's header or footer, so nothing leaks into the
// editor around it, nor into another look that keeps the outfit builder.
// =====================================================================

/** The self-hosted faces are declared from 400 up, but the files are
 *  variable from 200, so the light weight is set on the axis itself. */
const LIGHT = `font-weight:400;font-variation-settings:"wght" 230`;
const TOMATO = "var(--bk-accent,#d92b14)";
const ROOT = "[data-store-root]:where(:has(.t1o-header,.t1o-footer))";

const BUILDER = `
.t1o-builder{--head:5.75rem;--bar:4rem;--H:clamp(26rem,calc(100svh - var(--head) - 3.25rem - 4.75rem - var(--bar)),56rem);--W:min(100vw,calc(var(--H) / var(--sum)));display:grid;grid-template-columns:repeat(var(--rows),minmax(0,1fr));overflow:clip;color:var(--bk-ink)}
.t1o-hint{grid-column:1/-1;grid-row:1;height:3.25rem;display:flex;align-items:center;padding-inline:1rem;font-family:var(--bk-font-display);font-size:clamp(1.25rem,6.4vw,1.75rem);line-height:1.5;white-space:nowrap;font-weight:400;font-variation-settings:"wght" 330}
.t1o-strip{grid-column:1/-1;grid-row:calc(var(--row) + 1);position:relative;display:flex;min-width:0;height:calc(var(--W) * var(--r));overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;overscroll-behavior-x:contain;scrollbar-width:none;user-select:none;-webkit-user-select:none}
.t1o-strip::-webkit-scrollbar{display:none}
.t1o-ghosts{flex:none;width:calc((100% - var(--W)) / 2);display:flex;overflow:hidden}
.t1o-ghosts[data-side=before]{justify-content:flex-end}
.t1o-plate{position:relative;display:block;flex:none;width:var(--W);height:100%;overflow:clip}
.t1o-live{scroll-snap-align:center}
.t1o-ghost{cursor:pointer}
.t1o-live:focus-visible{outline:3px solid var(--bk-ink);outline-offset:-6px}
.t1o-ghost img,.t1o-live[data-on=false] img{opacity:.5}
.t1o-builder[data-figure]{--sum:1.8;--W:calc(var(--H) / var(--sum));--P:calc(var(--W) * .66)}
.t1o-builder[data-figure] .t1o-strip{z-index:calc(4 - var(--row))}
.t1o-builder[data-figure] .t1o-strip[data-strip="1"]{margin-top:calc(var(--W) * -.27)}
.t1o-builder[data-figure] .t1o-strip[data-strip="2"]{margin-top:calc(var(--W) * -.235)}
.t1o-builder[data-figure] .t1o-plate img{opacity:1!important}
.t1o-veil{grid-column:1/-1;grid-row:2/span var(--rows);z-index:5;pointer-events:none;--v:color-mix(in srgb,var(--bk-surface) 44%,transparent);background:linear-gradient(90deg,var(--v) calc(50% - var(--P) * .72),transparent calc(50% - var(--P) * .44),transparent calc(50% + var(--P) * .44),var(--v) calc(50% + var(--P) * .72))}
.t1o-builder[data-figure] .t1o-ghosts{width:calc((100% - var(--P)) / 2)}
.t1o-builder[data-figure] .t1o-plate{--k:.8;width:var(--P);overflow:visible}
.t1o-builder[data-figure] [data-strip="1"] .t1o-plate{--k:1}
.t1o-builder[data-figure] [data-strip="2"] .t1o-plate{--k:.6}
.t1o-builder[data-figure] .t1o-plate img{inset:0 auto auto 50%!important;width:calc(var(--W) * var(--k))!important;max-width:none;height:calc(var(--W) * var(--k))!important;translate:-50% 0}
.t1o-live img{transition:opacity .25s}
.t1o-builder[data-set]{grid-template-columns:repeat(2,minmax(0,1fr))}
.t1o-builder[data-set] .t1o-strip{--from:7%;height:calc(var(--H) * .5)}
.t1o-builder[data-set] .t1o-strip[data-strip="0"]{--from:-7%}
.t1o-builder[data-set] .t1o-ghosts{display:none}
.t1o-builder[data-set] .t1o-plate{width:100%}
.t1o-builder[data-set="3"] .t1o-strip[data-strip="0"]{height:calc(var(--H) * .6)}
.t1o-builder[data-set="3"] .t1o-strip:not([data-strip="0"]){grid-area:3/auto;height:calc(var(--H) * .4)}
.t1o-cells{grid-column:1/-1;display:grid;grid-template-columns:repeat(var(--rows),minmax(0,1fr));height:4.75rem}
.t1o-cell{min-width:0;display:flex;padding:.375rem .75rem 0;line-height:1.35}
.t1o-cell>:first-child{flex:1;display:flex;flex-direction:column;justify-content:space-between;padding-bottom:.375rem}
.t1o-cell+.t1o-cell{border-inline-start:1px solid var(--bk-divider)}
:is(.t1o-cell-name,.t1o-card-line>span,.t1o-line-name span,.t1o-side,.t1o-footer-word){text-align:left}
[class*="direction:rtl"] :is(.t1o-cell-name,.t1o-card-line>span,.t1o-line-name span,.t1o-side,.t1o-footer-word){text-align:right}
.t1o-cell-name{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;padding-bottom:.25em;font-size:.8125rem;font-weight:500;line-height:1.65}
.t1o-cell-price{font-size:.8125rem;font-weight:500}
.t1o-cell-sizes,.t1o-arrows,.t1o-shuffle b{display:none}
.t1o-bar{grid-column:1/-1;display:flex;height:var(--bar)}
.t1o-shuffle{flex:none;display:grid;place-items:center;width:var(--bar);background:var(--bk-surface-alt);color:var(--bk-ink)}
.t1o-shuffle span{display:block;transition:transform .7s cubic-bezier(.3,1.4,.5,1)}
.t1o-add{flex:1;min-width:0;min-height:4rem;width:100%;display:flex;align-items:center;justify-content:space-between;gap:1rem;padding-inline:1.125rem;background:${TOMATO};color:#fff;font-size:1.125rem;font-weight:700;text-align:start;transition:background-color .15s}
.t1o-add:hover{background:color-mix(in srgb,${TOMATO} 88%,black)}
.t1o-add:focus-visible,.t1o-shuffle:focus-visible{outline:3px solid var(--bk-surface);outline-offset:-7px}
.t1o-total{font-size:1.875rem;line-height:1;${LIGHT}}
@media (prefers-reduced-motion:no-preference){
.t1o-strip{animation:t1o-in 1s linear(0,.32 9%,.78 20%,1.03 31%,1.06 38%,1.02 52%,.995 66%,1) backwards;animation-delay:calc(var(--row) * 90ms)}
.t1o-strip:nth-of-type(odd){--from:-22%}
.t1o-cell-name{animation:t1o-name .35s cubic-bezier(.2,.7,.2,1)}
}
@media (prefers-reduced-motion:reduce){.t1o-shuffle span{transition:none}}
@keyframes t1o-in{from{transform:translateX(var(--from,22%))}}
@keyframes t1o-name{from{transform:translateY(40%);opacity:0}}
@media (min-width:1024px){
.t1o-builder{--head:6.75rem;--bar:5.5rem;--fit:clamp(24rem,calc(100svh - var(--head) - var(--bar)),70rem);--H:var(--fit);--W:min(56vw,calc(var(--H) / var(--sum)));--cell:clamp(4rem,calc(var(--H) * .165),6.75rem);--tw:41vw;grid-template-columns:minmax(0,41fr) minmax(0,59fr)}
.t1o-builder[data-still]{--tw:calc(100vw - var(--W));grid-template-columns:minmax(0,1fr) var(--W)}
.t1o-builder[data-set]{--H:min(var(--fit),60vw)}
.t1o-builder[data-set="2"]{--tw:38vw;grid-template-columns:minmax(0,1fr) repeat(2,31vw)}
.t1o-builder[data-set="3"]{--tw:37vw;grid-template-columns:minmax(0,1fr) 42vw 21vw}
.t1o-strip{grid-column:2;grid-row:var(--row)}
.t1o-builder[data-set="2"] .t1o-strip{grid-area:1/calc(var(--row) + 1);height:var(--H)}
.t1o-builder[data-set="3"] .t1o-strip[data-strip="0"]{grid-area:1/2/span 2;height:var(--H)}
.t1o-builder[data-set="3"] .t1o-strip:not([data-strip="0"]){grid-area:calc(var(--row) - 1)/3;height:calc(var(--H) * .5)}
.t1o-hint{--w:calc((var(--tw) - 5rem) / var(--len));--h:calc(var(--H) - var(--rows) * var(--cell) - 2.25rem);grid-column:1;grid-row:1/span var(--rows);align-self:start;height:auto;padding:clamp(1.25rem,calc(var(--H) * .05),2.25rem) 2rem 0;white-space:normal;font-size:clamp(2rem,max(min(var(--w) * 3.2,var(--h) / 2.7),min(var(--w) * 4.8,var(--h) / 4),min(var(--w) * 6.4,var(--h) / 5.3)),6.5rem);line-height:1.3;text-wrap:balance;${LIGHT}}
.t1o-veil{grid-column:2;grid-row:1/span var(--rows)}
.t1o-cells{grid-column:1;grid-row:1/span var(--rows);align-self:end;height:auto;grid-template-columns:minmax(0,1fr)}
.t1o-cell{height:var(--cell);align-items:center;justify-content:space-between;gap:1.5rem;padding:0 2rem;border-top:1px solid var(--bk-divider)}
.t1o-cell>:first-child{display:block;padding:0}
.t1o-cell+.t1o-cell{border-inline-start:0}
.t1o-cell-name{-webkit-line-clamp:1;font-size:clamp(1.0625rem,min(1.75vw,calc(var(--cell) * .26)),1.75rem);line-height:1.75;font-weight:500}
.t1o-cell-price{display:flex;align-items:baseline;gap:1.25rem;margin-top:.125rem;font-size:clamp(.9375rem,calc(var(--cell) * .17),1.125rem)}
.t1o-cell-sizes{display:flex;flex:1;flex-wrap:wrap;gap:0 .625rem;height:1.5em;overflow:hidden;font-size:.875rem}
.t1o-arrows{display:flex;flex:none}
.t1o-arrows button{display:grid;place-items:center;width:3rem;height:3rem;border:1px solid var(--bk-ink)}
.t1o-arrows button+button{border-inline-start:0}
.t1o-arrows button:hover{background:var(--bk-ink);color:var(--bk-surface)}
.t1o-shuffle{display:flex;align-items:center;justify-content:center;gap:.75rem;width:auto;padding-inline:2rem}
.t1o-shuffle b{display:block;font-size:1.1875rem;font-weight:700}
.t1o-add{min-height:5.5rem;padding-inline:2rem;font-size:1.25rem}
.t1o-total{font-size:3rem}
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
.t1o-box [data-catalog-grid]>:not(.t1o-grid){padding-inline:1rem}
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
.t1o-header{background:var(--bk-surface);color:var(--bk-ink);padding-top:env(safe-area-inset-top,0px)}
.t1o-header-row{position:relative;z-index:10;display:flex;align-items:center;justify-content:space-between;gap:.5rem;height:3.5rem;padding-inline:1rem .25rem;background:var(--bk-surface)}
.t1o-word{display:flex;align-items:center;gap:.625rem;min-width:2.75rem;min-height:2.75rem;font-size:1.875rem;line-height:1.3;${LIGHT}}
.t1o-word span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.t1o-ic{position:relative;display:inline-grid;place-items:center;width:2.75rem;height:2.75rem}
.t1o-ic:focus-visible,.t1o-word:focus-visible,.t1o-nav a:focus-visible{outline:3px solid var(--bk-ink);outline-offset:-3px}
.t1o-count{position:absolute;top:.125rem;inset-inline-start:.125rem;min-width:1.125rem;height:1.125rem;padding-inline:.1875rem;background:var(--bk-ink);color:var(--bk-surface);font-size:.6875rem;font-weight:700;line-height:1.125rem;text-align:center;transition:transform .3s cubic-bezier(.3,1.6,.5,1)}
.t1o-count[data-bump=true]{transform:scale(1.35)}
.t1o-nav{display:none}
.t1o-menu{--bk-ink:var(--t1o-field);--bk-primary:var(--t1o-field);--bk-on-primary:var(--t1o-ink);position:absolute!important;inset-inline:0;top:100%;height:calc(100dvh - 3.5rem - env(safe-area-inset-top,0px));overflow-y:auto;background:var(--t1o-ink);color:var(--t1o-field)}
.t1o-menu li{border:0!important}
.t1o-menu li a{display:flex;align-items:center;min-height:4rem;padding:.25rem 1rem;font-size:2.625rem;line-height:1.3;${LIGHT}}
.t1o-menu li a:focus-visible{outline:3px solid currentColor;outline-offset:-4px}
.t1o-menu ul{padding-block:1rem}
.t1o-menu>div:last-child:not(:first-child){padding:1rem}
@media (min-width:1024px){
.t1o-header-row{height:4.5rem;padding-inline:2rem 1.25rem}
.t1o-word{font-size:2.25rem}
.t1o-nav{display:flex;flex:1;gap:1.75rem;padding-inline-start:2.5rem;font-size:1rem;font-weight:500}
.t1o-nav a{display:inline-flex;align-items:center;min-height:2.75rem}
.t1o-nav a:hover{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:.4em}
.t1o-toggle{display:none!important}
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

const CSS = [BUILDER, SHEET, GRID, BANDS, CHROME, SHARED].join("").replace(/\n/g, "");

export function OutfitStyle() {
  return (
    <style href="bk-t1_outfit" precedence="bk-sections">
      {CSS}
    </style>
  );
}
