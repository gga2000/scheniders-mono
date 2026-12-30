// The product page's stage, as the five looks share it: where the photos,
// the words and the buying side stand, and how the one bar stays in reach.
// Colours, faces and the room behind the piece are each look's own
// (`[data-piece-stage=…]` in its stylesheet).
//
// A phone shows one photo at a time, as tall as leaves the name, the price
// and the first question on the first screen; the bar is there from the
// start. A computer keeps the buying side in place while the photos pass.
// Where a look's header lies over the stage, `--over` is its height.
//
// A photo that is pressed grows to twice the screen before the look's own
// ground (its dialog): a piece without a background needs one there too.

import { FIT_CSS } from "../../helpers/fit";
import { PROMO_CSS } from "./page-parts";
import { lead } from "./title-face";

/** A piece that stands in the look's room, or its name where it has no photo. */
const POSED = ":is([data-cut],[data-bare],[data-print])";

export const STAGE_CSS = `${FIT_CSS}${PROMO_CSS}
.t1s{--top:3.5rem;--bar:4.25rem;--peek:5.5rem;position:relative;display:flex;flex-direction:column;color:var(--bk-ink)}
.t1s[data-asks]{--peek:9.75rem}
.t1s-side{display:contents}
.t1s-photos{position:relative}
.t1s-track{display:flex;height:calc(clamp(100vw,calc(100svh - var(--t1-promo,0px) - var(--top) - var(--bar) - var(--peek)),133.4vw) + var(--over,0px));overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;overscroll-behavior-x:contain;scrollbar-width:none}
.t1s-track::-webkit-scrollbar{display:none}
.t1s-cell{position:relative;flex:none;display:flex;flex-direction:column;width:100%;min-width:0;padding-top:var(--over,0px);overflow:hidden;scroll-snap-align:start;scroll-snap-stop:always}
.t1s-photo{position:relative;flex:1;min-height:0;width:100%;cursor:zoom-in}
.t1s-photo:focus-visible{outline:3px solid var(--bk-ink);outline-offset:-5px}
.t1s-title{display:none}
.t1s-poster{flex:none;display:block}
.t1s-poster-lines{display:block}
.t1s-poster-stack{display:none}
.t1s-under>span>span{padding-top:calc(var(--t1s-gap,0) * .5em)}
.fit:has(+.t1s-under)>span>span{padding-bottom:calc(var(--t1s-gap,0) * .5em)}
.t1s-track:has([data-bare]){height:auto}
[data-bare] .t1s-poster{padding-block:.75rem 3.5rem}
[data-bare] .t1s-poster-lines{display:none}
[data-bare] .t1s-poster-stack{display:block}
.t1s-marks{position:absolute;inset:auto 0 0;display:flex}
.t1s-marks button{flex:1;display:flex;align-items:flex-end;height:2.75rem}
.t1s-marks i{width:100%;height:.3125rem;background:var(--t1s-mark,var(--bk-surface-alt));transition:background-color .25s}
.t1s-marks [aria-current] i{background:var(--t1-go)}
.t1s-marks button:focus-visible{outline:3px solid var(--bk-ink);outline-offset:-3px}
.t1s-photos:has(.t1s-marks) [data-clip-badge]{bottom:3.25rem}
.t1s-photos>dialog{background:var(--bk-surface)}
.t1s-photos>dialog>div>div{display:grid}
.t1s-photos>dialog img{margin:auto}
.t1s-photos>dialog button{background:var(--bk-primary)!important;color:var(--bk-on-primary)!important}
.t1s-panel{order:1}
.t1s-words{order:2}
.t1s-say{display:flex;flex-direction:column;padding:.75rem 1rem 1.5rem}
.t1s-say p,.t1s-say h1{unicode-bidi:isolate}
.t1s-name{font-size:clamp(1.5rem,10vw * min(1,24 / var(--letters)),3rem);font-weight:var(--t1-title-weight,800);line-height:${lead(1.2)};text-wrap:balance;overflow-wrap:break-word}
.t1s-price{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 .625rem;font-size:1.5rem;font-weight:800;line-height:1.6}
.t1s-price s{font-size:1.0625rem;font-weight:500}
.t1s-saved{font-size:.9375rem;font-weight:700}
.t1s-bar .t1-go{--beside:7.75rem}
@media (max-width:379px){.t1s-bar .t1-go{--beside:6.5rem;gap:.5rem;padding-inline:1rem .75rem}}
@media (max-width:339px){.t1s-bar .t1-go{--say:1.0625rem}}
@media (max-width:1023px){
.t1s[data-poster] .t1s-top{display:flex;justify-content:space-between;gap:1rem}
.t1s[data-poster] .t1s-name{font-family:var(--bk-font-body);font-size:1.0625rem;font-weight:600;line-height:1.5;padding-top:.1875rem}
.t1s[data-poster] .t1s-price{flex:none;flex-direction:column;align-items:flex-end;font-size:1.375rem}
}
.t1s-line,.t1s-notes{order:1;margin-top:1.25rem}
.t1s-line{font-size:1rem;line-height:1.75;white-space:pre-line}
.t1s-notes li{border-top:1px solid var(--bk-divider)}
.t1s-notes button{display:flex;align-items:center;justify-content:space-between;gap:1rem;width:100%;min-height:3.25rem;font-size:1rem;font-weight:600;line-height:1.5;text-align:start}
.t1s-ask{margin-top:.75rem}
.t1s-ask-name{display:flex;align-items:center;gap:.5rem;min-height:2.75rem;font-size:1rem;font-weight:500}
.t1s-ask-name b{font-weight:700}
.t1s-guide{display:flex;align-items:center;gap:.375rem;min-height:2.75rem;margin-inline-start:auto;font-size:.9375rem;font-weight:600}
.t1s-guide span+span{text-decoration:underline;text-underline-offset:.35em}
.t1s-colours{display:grid;grid-template-columns:repeat(auto-fit,minmax(5rem,1fr))}
.t1s-colours:has(>:is(:nth-child(5),:nth-child(6)):last-child){grid-template-columns:repeat(3,minmax(0,1fr))}
.t1s-colour{position:relative;min-width:0;min-height:3.5rem;padding:.25rem .5rem;overflow:hidden;border-radius:var(--t1-r,0);background:var(--t1-opt,var(--bk-surface-alt));font-size:.9375rem;font-weight:700;line-height:1.3;transition:box-shadow .15s}
.t1s-colour[aria-pressed=true]{box-shadow:inset 0 0 0 4px var(--bk-ink),inset 0 0 0 7px var(--t1s-ring,var(--bk-surface-alt))}
.t1s-colour:disabled{opacity:.4;text-decoration:line-through}
.t1s-colours[data-pictured]{grid-template-columns:repeat(auto-fill,minmax(4.25rem,1fr))!important;gap:.375rem}
[data-pictured]>.t1s-colour{aspect-ratio:3/4}
[data-pictured]>.t1s-colour bdi{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
[data-pictured]>.t1s-colour[aria-pressed=true]::after{content:"";position:absolute;inset:0;box-shadow:inset 0 0 0 4px var(--bk-ink),inset 0 0 0 7px var(--t1s-ring,var(--bk-surface-alt))}
.t1s-ask .t1-opts{margin-top:0}
.t1s-ask .t1-opts:not([data-wide]):has(>:nth-child(6):last-child){grid-template-columns:repeat(6,minmax(0,1fr))}
.t1s-ask .t1-opts:not([data-wide]):has(>:nth-child(4):last-child){grid-template-columns:repeat(4,minmax(0,1fr))}
.t1s-ask .t1-opt{min-height:3.25rem;font-size:1.125rem}
:is(.t1s-colour,.t1s-guide,.t1s-notes button):focus-visible{outline:3px solid var(--t1-focus,var(--bk-ink));outline-offset:2px}
.t1s-ask[data-want] [role=group]{outline:3px solid var(--t1-go);outline-offset:4px}
.t1s-known{display:flex;flex-wrap:wrap;gap:.25rem 1.25rem;margin-top:.75rem;font-size:1rem;line-height:1.6}
.t1s-bar{z-index:30;display:flex}
.t1s-bar[data-pinned]{position:fixed;inset:auto 0 0;transition:translate .3s cubic-bezier(.2,.7,.2,1),visibility .3s}
.t1s-bar[data-pinned][data-away]{translate:0 100%;visibility:hidden}
.t1s-bar .t1-go{flex:1;width:auto;min-width:0}
.t1s-wa:focus-visible{outline:3px solid currentColor;outline-offset:-7px}
.t1s-bar .t1-go:disabled{background:color-mix(in srgb,var(--bk-ink) 16%,var(--bk-surface));color:var(--bk-ink);cursor:not-allowed}
.t1s-in{display:flex;align-items:center;gap:.5rem}
.t1s-wa{flex:none;display:grid;place-items:center;width:4.25rem;padding-bottom:env(safe-area-inset-bottom,0px);background:var(--bk-ink);color:var(--bk-surface)}
.t1s-words{padding:2rem 1rem 2.25rem}
.t1s-words>*+*{margin-top:1.25rem}
.t1s-lead{font-size:clamp(1.5rem,6.6vw,2rem);font-weight:700;line-height:1.5;text-wrap:pretty}
.t1s-text{font-size:1.0625rem;line-height:1.85;white-space:pre-line}
.t1s-facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1.25rem 1rem}
.t1s-facts dt{font-size:.875rem;font-weight:500;line-height:1.6}
.t1s-facts dd{unicode-bidi:isolate;font-size:1.1875rem;font-weight:700;line-height:1.5}
.t1s-facts [data-note] dt{font-size:1.1875rem;font-weight:700;line-height:1.5}
.t1s-facts [data-note] dd{unicode-bidi:plaintext;font-size:.9375rem;font-weight:400;line-height:1.7}
.t1s-answer{padding:.25rem 1.125rem 2.25rem;font-size:1.125rem;line-height:1.85;white-space:pre-line}
.t1s-sizes{padding:0 1.125rem 1.5rem}
.t1s-sizes li{display:flex;align-items:baseline;gap:1rem;padding-block:.625rem}
.t1s-sizes b{flex:none;min-width:4rem;font-size:1.5rem;font-weight:800;line-height:1.4}
.t1s-sizes span{font-size:1rem;line-height:1.7;white-space:pre-line}
@media (prefers-reduced-motion:no-preference){
.t1s-label{animation:t1s-label .3s cubic-bezier(.2,.7,.2,1)}
.t1s-photos>dialog img{animation:t1s-large .35s cubic-bezier(.2,.7,.2,1)}
.t1s-photos[data-led] .t1s-cell:first-child img{animation:t1s-led .35s ease-out}
.t1s-in span{animation:t1-done .4s cubic-bezier(.3,1.6,.5,1)}
}
@media (prefers-reduced-motion:reduce){.t1s-bar[data-pinned]{transition:none}}
@keyframes t1s-label{from{transform:translateY(45%);opacity:0}}
@keyframes t1s-led{from{opacity:.2}}
@keyframes t1s-large{from{scale:.5}}
@keyframes t1s-paper{from{transform:translateX(var(--t1s-from))}}
@media (min-width:640px) and (max-width:1023px){
.t1s-track{height:calc(clamp(50vw,calc(100svh - var(--t1-promo,0px) - var(--top) - var(--bar) - var(--peek)),66.7vw) + var(--over,0px))}
.t1s-cell:not(${POSED},:only-child){width:50%}
.t1s-say{padding-inline:2rem}
.t1s-words{padding:3rem 2rem}
}
@media (min-width:1024px){
.t1s{--top:4.5rem;--bar:5.25rem;--h:clamp(30rem,calc(100svh - var(--t1-promo,0px) - var(--top)),80rem);--panel:clamp(21.25rem,29vw,32.5rem);display:grid;grid-template-columns:var(--panel) minmax(0,1fr)}
.t1s-side{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-content:start;grid-area:1/2}
.t1s-photos,.t1s-track{display:contents}
.t1s-marks{display:none}
.t1s-cell{width:auto!important;aspect-ratio:4/5}
.t1s-cell:not(:first-child){padding-top:0}
.t1s-title{display:grid;align-content:center;aspect-ratio:4/5;overflow:hidden}
.t1s-cell:first-child,.t1s-cell:first-child:not(${POSED})+*{height:calc(var(--h) + var(--over,0px));aspect-ratio:auto}
.t1s-cell:first-child${POSED}{grid-column:1/-1}
.t1s-cell${POSED},.t1s-title{container-type:size}
.t1s-cell .t1s-poster{--under:0;--most:calc((100cqh + var(--over,0px) - .75rem) / (var(--stack) * var(--line,1) + var(--gaps) * var(--t1s-gap,0) + .4 + var(--under)));--fit-max:var(--most);position:absolute;inset:0;display:grid;align-content:center;padding-block:0 calc(var(--most) * var(--under))}
.t1s-cell .t1s-poster[data-hangs]{--under:.34}
.t1s[class*="direction:ltr"] .t1s-cell .t1s-poster{--most:calc((100cqh - .75rem) / (var(--stack) * var(--line,1) + var(--gaps) * var(--t1s-gap,0) + .4 + var(--under)));top:var(--over,0px)}
.t1s-title .t1s-poster{--fit-max:calc((100cqh - 3rem) / (var(--stack) * var(--line,1) + var(--gaps) * var(--t1s-gap,0) + .3))}
.t1s-poster-lines{display:none}
.t1s-poster-stack{display:grid}
.t1s-words{grid-column:1/-1;padding:clamp(2rem,3vw,3.5rem)}
.t1s-photos[data-odd]+.t1s-words{grid-column:auto;display:flex;flex-direction:column;justify-content:space-between}
.t1s-lead{font-size:clamp(1.625rem,2.3vw,2.75rem);line-height:1.45}
.t1s-words:not([data-odd]+*)>*{max-width:52rem}
.t1s-panel{grid-area:1/1;order:0;min-width:0;padding-top:var(--over,0px)}
.t1s-panel-in{position:sticky;top:var(--top);display:flex;flex-direction:column;height:calc(100svh - var(--top));max-height:calc(var(--h) + var(--t1-promo,0px))}
.t1s-say{flex:1;min-height:0;overflow-y:auto;scrollbar-width:none;gap:1rem;padding:clamp(1.25rem,3.4svh,2.25rem) clamp(1.5rem,2.1vw,2.25rem) calc(1.25rem + var(--t1-promo,0px))}
.t1s-say>*{flex:none}
.t1s-name{font-size:clamp(1.375rem,2.6vw * min(1,28 / var(--letters)),3rem);line-height:${lead(1.25)}}
.t1s-price{margin-top:.375rem;font-size:clamp(1.375rem,1.7vw,1.875rem)}
.t1s-line{order:0;margin:0;max-height:7rem;overflow-y:auto;scrollbar-width:none}
.t1s-notes{order:0;flex:1 1 0;container:t1s-notes/size;min-height:2.75rem;margin:0;overflow-y:auto;scrollbar-width:none}
.t1s-line+.t1s-notes{margin-top:-.25rem}
.t1s-notes ul{display:flex;flex-wrap:wrap;gap:0 1.25rem}
.t1s-notes li{border:0}
.t1s-notes button{min-height:2.75rem;font-size:.9375rem;text-decoration:underline;text-underline-offset:.35em}
.t1s-notes .material-symbols-outlined{display:none}
@container t1s-notes (min-height:3.9rem) and (max-height:5.49rem){.t1s-notes button{min-height:1.95rem}}
@container t1s-notes (max-height:3.89rem){
.t1s-notes ul:not(:has(>:nth-child(4))){flex-wrap:nowrap;gap:.75rem}
.t1s-notes ul:not(:has(>:nth-child(4)))>li{min-width:0}
.t1s-notes ul:not(:has(>:nth-child(4))) button{font-size:min(.9375rem,4.1cqw);white-space:nowrap}
}
@container t1s-notes (min-height:8.875rem){
.t1s-notes ul:not(:has(>:nth-child(4))){display:block}
.t1s-notes ul:not(:has(>:nth-child(4)))>li{border-top:1px solid var(--bk-divider)}
.t1s-notes ul:not(:has(>:nth-child(4))) button{min-height:2.875rem;font-size:1rem;text-decoration:none}
.t1s-notes ul:not(:has(>:nth-child(4))) .material-symbols-outlined{display:block}
}
.t1s-notes button:hover span:first-child,.t1s-guide:hover span+span{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:.35em}
.t1s-asks{margin-top:auto}
.t1s-ask .t1-opt{min-height:3.5rem}
.t1s-bar,.t1s-bar[data-pinned]{position:sticky;inset:auto;bottom:0;translate:none!important;visibility:visible!important}
.t1s-bar .t1-go{--wide:var(--panel);--beside:calc(clamp(4.25rem,5.6vw,6rem) + clamp(1.5rem,2.1vw,2.25rem) + clamp(1rem,1.4vw,1.5rem) + 1rem);--say:clamp(1.0625rem,1.3vw,1.375rem);min-height:var(--bar);padding-inline:clamp(1.5rem,2.1vw,2.25rem) clamp(1rem,1.4vw,1.5rem)}
.t1s-wa{width:clamp(4.25rem,5.6vw,6rem)}
@media (max-width:1199px){
.t1s-bar .t1-go{--beside:calc(clamp(4.25rem,5.6vw,6rem) + 2.5rem);--say:1rem;--price:1.25rem;gap:.5rem;padding-inline:1.25rem .75rem}
}
.t1-sheet.t1s-paper{--t1s-from:-100%;width:max(var(--panel),24rem);margin:0 auto 0 0}
.t1-sheet.t1s-paper:has([class*="direction:rtl"]){--t1s-from:100%;margin:0 0 0 auto}
.t1s-answer,.t1s-sizes{padding-inline:2rem}
.t1s-answer{font-size:1.375rem;line-height:1.75}
}
@media (min-width:1024px) and (max-height:42rem){
.t1s{--bar:4.5rem}
.t1s-say{gap:.5rem;padding-block:1rem calc(.75rem + var(--t1-promo,0px))}
.t1s-name{font-size:clamp(1.375rem,2.2vw * min(1,28 / var(--letters)),2.25rem)}
.t1s-price{margin-top:0}
.t1s-ask{margin-top:.25rem}
.t1s-ask-name,.t1s-guide{min-height:2.25rem}
.t1s-colour,.t1s-ask .t1-opt{min-height:2.75rem}
.t1s-known{margin-top:.375rem;font-size:.9375rem}
}
@media (min-width:1024px) and (prefers-reduced-motion:no-preference){.t1-sheet.t1s-paper{animation:t1s-paper .32s cubic-bezier(.2,.7,.2,1)}}
`.replace(/\n/g, "");
