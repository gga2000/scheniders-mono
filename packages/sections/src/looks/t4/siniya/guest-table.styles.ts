import { titleLines, titleSize } from "../shell/title-size";

// A plate goes round the table to its seat (`--a`) and turns back by as much:
// a jar or a letter on it stands upright wherever it sits.
export const GUEST_TABLE_CSS = `
.t4gt{position:relative;background:var(--bk-secondary);color:var(--bk-primary-on-secondary);padding:7.25rem 0 3rem;overflow:hidden}
.t4gt-words{padding-inline:1.25rem;text-align:center}
.t4gt h2{font-family:var(--bk-font-display);font-weight:800;font-size:${titleSize("clamp(3rem,14vw,6.5rem)", "89vw")};line-height:${titleLines(1.08)};text-wrap:balance}
.t4gt-words p{margin:.6rem auto 0;max-width:26rem;font-size:1.0625rem;font-weight:500;line-height:1.75;text-wrap:balance}
.t4gt-table{container-type:inline-size;position:relative;width:min(100% - .5rem,40rem);aspect-ratio:1;margin:1rem auto 0}
.t4gt-cloth{position:absolute;inset:-2%;width:104%;height:104%;color:var(--bk-surface-alt);filter:drop-shadow(0 1rem 1.2rem color-mix(in srgb,var(--bk-dark) 35%,transparent))}
.t4gt-plate{position:absolute;top:50%;left:50%;width:var(--plate);aspect-ratio:1;translate:-50% -50%;transform:rotate(var(--a)) translateY(var(--ring)) rotate(calc(var(--a)*-1));transition:transform .7s cubic-bezier(.2,.8,.2,1),width .5s cubic-bezier(.2,.8,.2,1)}
.t4gt-plate>span{position:absolute;inset:0;border-radius:50%;overflow:hidden;background:var(--bk-surface);box-shadow:0 .8rem 1rem -.5rem color-mix(in srgb,var(--bk-dark) 60%,transparent);animation:t4gt-serve .55s cubic-bezier(.2,.9,.3,1)}
.t4gt-plate img{scale:1.045}
.t4gt-free{border-radius:50%;background:radial-gradient(closest-side,var(--bk-surface-alt) 0 62%,color-mix(in srgb,var(--bk-primary) 13%,var(--bk-surface-alt)) 64%,color-mix(in srgb,white 62%,var(--bk-surface-alt)) 68% 100%);box-shadow:0 .5rem .8rem -.4rem color-mix(in srgb,var(--bk-dark) 45%,transparent)}
.t4gt-plate:active>span{scale:.94}
.t4gt-bill{position:absolute;top:50%;left:50%;translate:-50% -50%;display:grid;place-content:center;justify-items:center;width:31%;aspect-ratio:1;border-radius:50%;background:var(--bk-primary);color:var(--bk-secondary-on-primary);text-align:center;font-family:var(--bk-font-display);font-weight:800}
.t4gt-bill bdi{font-size:min(8cqw,calc(25cqw/(var(--digits)*.56)));line-height:1;font-variant-numeric:tabular-nums}
.t4gt-bill small{font-size:.9375rem;font-weight:700;margin-top:.2rem}
.t4gt-bill span{font-size:clamp(1rem,4.4vw,1.6rem);line-height:1.25;padding:.75rem;text-wrap:balance}
.t4gt-side{margin-top:1.5rem;min-width:0}
.t4gt ul{display:flex;gap:.9rem;overflow-x:auto;padding:.35rem 1.25rem .5rem;scroll-padding-inline:1.25rem;scroll-snap-type:x proximity;scrollbar-width:none}
.t4gt ul::-webkit-scrollbar{display:none}
.t4gt li{flex:0 0 6.5rem;scroll-snap-align:start}
.t4gt li button{display:grid;justify-items:center;align-content:start;gap:.3rem;width:100%;height:100%;text-align:center;font-weight:700;font-size:.9688rem;line-height:1.35}
.t4gt li button:disabled{opacity:.5}
.t4gt li button>:nth-child(2){overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;text-wrap:balance}
.t4gt li [data-t4-price]{font-size:.875rem;font-weight:600;margin-top:auto}
.t4gt li small{font-size:.8em}
.t4gt li s{display:none}
.t4gt-pick{position:relative;width:5.75rem;aspect-ratio:1;margin-bottom:.35rem}
.t4gt-pick>span{position:absolute;inset:0;border-radius:50%;overflow:hidden;background:var(--bk-surface-alt)}
.t4gt-pick img{scale:1.045}
.t4gt-pick>b{position:absolute;bottom:-.15rem;inset-inline-end:-.15rem;display:grid;place-items:center;width:2rem;height:2rem;border-radius:50%;background:var(--bk-primary);color:var(--bk-secondary-on-primary);font-size:1rem;line-height:1;font-variant-numeric:tabular-nums;animation:t4gt-serve .35s cubic-bezier(.2,.9,.3,1)}
.t4gt-go{display:flex;align-items:center;justify-content:center;width:calc(100% - 2.5rem);min-height:3.75rem;margin:1.25rem auto 0;border-radius:99px;background:var(--bk-primary);color:var(--bk-secondary-on-primary);font-family:var(--bk-font-display);font-weight:800;font-size:1.3rem;transition:scale .2s}
.t4gt-go:active{scale:.98}
.t4gt-go:disabled{background:color-mix(in srgb,var(--bk-primary) 22%,var(--bk-secondary));color:var(--bk-primary-on-secondary)}
@keyframes t4gt-serve{from{scale:.4;opacity:0}}
@media (min-width:900px){
.t4gt{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,42rem);grid-template-areas:"w t" "s t";gap:2rem 4rem;align-items:center;padding:9rem max(2.5rem,calc((100% - 78rem)/2)) 6rem}
.t4gt-words{grid-area:w;align-self:end;padding:0;text-align:var(--t4-side,start)}
.t4gt h2{font-size:${titleSize("clamp(3.4rem,7.2vw,6.5rem)", "calc(min(100vw - 5rem,78rem) - 46rem)")}}
.t4gt-words p{margin-inline:0;font-size:1.25rem}
.t4gt-table{grid-area:t;margin:0 auto;width:min(100%,82svh)}
.t4gt-side{grid-area:s;align-self:start;margin:0}
.t4gt ul{flex-wrap:wrap;overflow:visible;padding:0;gap:1.25rem 1rem}
.t4gt li{flex:0 0 7rem}
.t4gt-go{width:auto;display:inline-flex;margin:2rem 0 0;padding-inline:2.5rem}
}
@media (prefers-reduced-motion:reduce){.t4gt-plate{transition:none}.t4gt-plate>span,.t4gt-pick>b{animation:none}}
[data-bk-motion=reduce] :is(.t4gt-plate>span,.t4gt-pick>b){animation:none}
`;
