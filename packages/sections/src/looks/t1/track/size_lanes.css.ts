// The lanes' stylesheet. The geometry is three numbers: the paint line's
// thickness, the width of the number box, and a lane's height at rest.
//
// The start line is one unbroken line down every lane, so opening a lane
// moves only the horizontal lines. Lane heights are plain lengths, so the
// rows can slide from one to the other; with five lanes, one open and four
// narrowed fill the height of five at rest and the page below never moves.
//
// In an open lane the pieces share its whole length, and each lays itself
// out by the width it gets: photo over words, or beside them when it is wide.

export const LANES_CSS = `
.tk-lanes{--ln:4px;--num:104px;--tk-stripe:44px;--tk-open:384px;--tk-lane:calc((var(--tk-open) + 4 * var(--tk-stripe)) / 5);--paint:var(--bk-ink,#f7f2e8);color:var(--paint);overflow:clip}
.tk-head{padding:20px 16px 18px}
.tk-title{font-family:var(--bk-font-display);font-weight:900;font-size:clamp(2.125rem,10.4vw,2.75rem);line-height:1.25;text-align:start;text-wrap:balance}
.tk-sub{margin-top:4px;font-size:1rem;line-height:1.5;text-align:start}
.tk-track{display:grid;border-block:var(--ln) solid var(--paint);transition:grid-template-rows .38s cubic-bezier(.2,.8,.2,1)}
.tk-lane{position:relative;min-width:0;min-height:0;display:grid;grid-template-columns:var(--num) minmax(0,1fr);contain:paint}
.tk-lane+.tk-lane>.tk-num{border-top:var(--ln) solid var(--paint)}
.tk-lane+.tk-lane>.tk-run{border-top:var(--ln) solid var(--bk-surface)}
.tk-num{position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:0;min-height:0;overflow:hidden;border-inline-end:var(--ln) solid var(--paint);background:var(--bk-surface);color:inherit;text-align:center}
button.tk-num{cursor:pointer}
.tk-digit{display:block;font-family:var(--bk-font-display);font-weight:900;line-height:1;letter-spacing:-.05em;font-variant-numeric:tabular-nums;white-space:nowrap;transition:font-size .38s cubic-bezier(.2,.8,.2,1)}
.tk-digit[data-paint="1"]{font-size:84px}.tk-digit[data-paint="2"]{font-size:68px}.tk-digit[data-paint="3"]{font-size:54px}.tk-digit[data-paint="4"]{font-size:42px}
.tk-digit[data-paint="word"]{font-size:23px;line-height:1.25;letter-spacing:0;white-space:normal;padding-inline:8px;overflow-wrap:anywhere}
.tk-lane[data-open]>.tk-num:is(button){justify-content:space-between;padding-block:20px 0;background:var(--paint);color:var(--bk-surface)}
.tk-num-foot{display:flex;width:100%;min-height:48px;align-items:center;justify-content:space-between;padding-inline:12px 8px;font-weight:700;font-size:14px;border-top:var(--ln) solid var(--bk-surface)}
.tk-lanes[data-any-open] .tk-lane:not([data-open]) .tk-digit:not([data-paint="word"]){font-size:34px}
.tk-lanes[data-any-open] .tk-lane:not([data-open]) .tk-digit[data-paint="word"]{font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.tk-num:focus-visible,.tk-photo:focus-visible,.tk-buy:focus-visible,.tk-rest:focus-visible,.tk-name:focus-visible{outline:3px solid var(--bk-secondary,#17120f);outline-offset:-6px;box-shadow:inset 0 0 0 3px var(--paint)}
.tk-run{background:var(--paint);color:var(--bk-secondary);display:flex;min-width:0;min-height:0;overflow-x:auto;overflow-y:hidden;overscroll-behavior-x:contain;scroll-snap-type:x proximity;scrollbar-width:none}
.tk-run::-webkit-scrollbar{display:none}
.tk-item{flex:none;display:flex;min-height:0;scroll-snap-align:start;animation:tk-sprint .62s cubic-bezier(.12,.72,.12,1) calc(var(--row,0)*55ms) backwards}
.tk-item:first-child{animation:none}
@keyframes tk-sprint{from{transform:translateX(calc(var(--i)*var(--from,-100%)))}}
.tk-lanes[data-rtl]{--from:100%}
.tk-piece{flex:1;min-width:0;display:flex}
.tk-photo{position:relative;display:block;height:100%;aspect-ratio:1;overflow:hidden}
.tk-photo[data-cut] img{object-fit:contain;padding:4%}
.tk-info{display:none;min-width:0;text-align:start}
.tk-name{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:1;overflow:hidden;font-family:var(--bk-font-display);font-weight:800;font-size:16px;line-height:1.6;padding-bottom:.15em}
.tk-name{text-align:left}.tk-lanes[data-rtl] .tk-name{text-align:right}
.tk-price{font-weight:600;font-size:15px;line-height:1.4;font-variant-numeric:tabular-nums}
.tk-buy{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;min-height:48px;margin-top:8px;background:var(--bk-secondary);color:var(--bk-primary);font-weight:800;font-size:15px}
.tk-buy:active{opacity:.85}
.tk-lane[data-open] .tk-item{flex:1 0 216px;container-type:inline-size}
.tk-lane[data-open] .tk-item+.tk-item{border-inline-start:var(--ln) solid var(--bk-surface)}
.tk-lane[data-open] .tk-piece{flex-direction:column}
.tk-lane[data-open] .tk-photo{width:100%;height:auto;aspect-ratio:auto;flex:1 1 0;min-height:0}
.tk-lane[data-open] .tk-info{display:block;width:100%;padding:10px 12px 12px}
.tk-rest{display:flex;width:100%;min-height:52px;align-items:center;gap:12px;padding-inline:16px;border-bottom:var(--ln) solid var(--paint);font-weight:700;font-size:15px;text-align:start}
.tk-rest-list{display:flex;flex:1;gap:10px;min-width:0;overflow:hidden;font-family:var(--bk-font-display);font-weight:900;font-size:17px;white-space:nowrap}
.tk-note{padding:14px 16px;font-weight:700;font-size:15px;line-height:1.5;text-align:start;border-bottom:var(--ln) solid var(--paint)}
.tk-lanes[data-size-lanes="solo"]{--num:76px}
[data-size-lanes="solo"] .tk-lane[data-open] .tk-photo{flex:none;aspect-ratio:1/1}
@media (min-width:1024px){
.tk-lanes{--ln:6px;--num:280px;--tk-stripe:64px;--tk-open:clamp(340px,min(max(436px,46svh),calc(100svh - 290px)),640px)}
.tk-head{display:flex;align-items:baseline;justify-content:space-between;gap:48px;padding:22px 40px 20px}
.tk-title{font-size:clamp(48px,4.5vw,64px);line-height:1.25}
.tk-sub{font-size:20px}
.tk-digit[data-paint="1"],.tk-digit[data-paint="2"]{font-size:158px}.tk-digit[data-paint="3"]{font-size:112px}.tk-digit[data-paint="4"]{font-size:84px}.tk-digit[data-paint="word"]{font-size:40px;padding-inline:20px}
.tk-lane[data-open]>.tk-num .tk-digit:not([data-paint="word"]){font-size:180px}
.tk-lane[data-open]>.tk-num .tk-digit[data-paint="3"]{font-size:136px}
.tk-lanes[data-any-open] .tk-lane:not([data-open]) .tk-digit:not([data-paint="word"]){font-size:44px}
.tk-lanes[data-any-open] .tk-lane:not([data-open]) .tk-digit[data-paint="word"]{font-size:20px}
.tk-num-foot{padding-inline:24px 20px;min-height:60px;font-size:18px}
.tk-info{display:flex;flex-direction:column;justify-content:center;width:172px;padding-inline:16px}
.tk-name{font-size:17px;-webkit-line-clamp:2}
.tk-price{margin-top:2px;font-size:16px}
.tk-lanes[data-any-open] .tk-lane:not([data-open]) .tk-info{display:none}
.tk-lane[data-open] .tk-item{flex-basis:316px}
.tk-lane[data-open] .tk-info{padding:12px 16px 16px}
.tk-lane[data-open] .tk-name{-webkit-line-clamp:1;font-size:18px}
.tk-rest{min-height:60px;padding-inline:40px;font-size:17px}.tk-rest-list{gap:20px;font-size:22px}
.tk-note{padding:18px 40px;font-size:18px}
.tk-lanes[data-size-lanes="solo"]{--num:240px}
}
@container (min-width:480px){
.tk-lane[data-open] .tk-piece{flex-direction:row}
.tk-lane[data-open] .tk-photo{flex:0 0 56%;width:auto;height:100%}
.tk-lane[data-open] .tk-info{display:flex;flex-direction:column;justify-content:center;flex:1;width:auto;max-width:520px;padding:20px 4.8cqi}
.tk-lane[data-open] .tk-name{-webkit-line-clamp:3;font-size:clamp(20px,4.6cqi,32px);line-height:1.5}
.tk-lane[data-open] .tk-price{font-size:clamp(16px,3.4cqi,22px)}
.tk-lane[data-open] .tk-buy{margin-top:16px}
[data-size-lanes="solo"] .tk-lane[data-open] .tk-photo{flex:0 0 min(56%,480px);height:auto}
}
@media (hover:hover){button.tk-num:hover{background:var(--bk-surface-alt)}.tk-lane[data-open]>button.tk-num:hover{background:var(--paint)}.tk-rest:hover{background:var(--bk-surface-alt)}}
@media (prefers-reduced-motion:reduce){.tk-track,.tk-digit{transition:none}.tk-item{animation:none}}
[data-bk-motion="reduce"] :is(.tk-track,.tk-digit){transition:none}[data-bk-motion="reduce"] .tk-item{animation:none}
`;
