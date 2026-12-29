import { titleLines, titleSize } from "../shell/title-size";
import { AFTER_OWN } from "./laps";

// The table: one cloth in window light, the dish in the middle of it and
// what goes in it on a sheet laid over its edge. A product's own words, a
// panel on the page, get room before it.
export const DISH_BASKET_CSS = `
.t4di{position:relative;isolation:isolate;overflow:clip;background:#3a1329;color:var(--bk-light);--lap:2.25rem;border-radius:var(--lap) var(--lap) 0 0}
${AFTER_OWN} .t4di{margin-top:calc(var(--lap)*-1)}
div:has(>[data-section-type=piece_story])+div .t4di{margin-top:2.5rem}
.t4di-cloth{position:absolute;inset:0;z-index:-1}
.t4di-cloth img{object-position:50% 0}
.t4di-cloth .t4di-wide{display:none}
.t4di-in{padding:5.5rem 0 1rem}
.t4di h2{padding-inline:1.25rem;font-family:var(--bk-font-display);font-weight:900;font-size:${titleSize("clamp(3.1rem,14.5vw,5.5rem)", "89vw")};line-height:${titleLines(1.12)};text-wrap:balance}
.t4di-tabs{display:flex;gap:1.5rem;overflow-x:auto;padding-inline:1.25rem;margin-top:.35rem;scrollbar-width:none}
.t4di-tabs::-webkit-scrollbar{display:none}
.t4di-tabs button{flex:none;min-height:3rem;font-weight:700;font-size:1.1875rem;opacity:.66;transition:opacity .25s,color .25s}
.t4di-tabs button[aria-pressed=true]{color:#ffb514;opacity:1}
.t4di-plate{position:relative;width:min(94vw,26rem);aspect-ratio:1;margin:1rem auto -5.5rem;filter:drop-shadow(1.1rem 1.6rem 1.3rem rgb(0 0 0/.55));animation:t4di-roll .8s cubic-bezier(.16,1,.3,1)}
.t4di-list{position:relative;margin-inline:.75rem;border-radius:1.9rem;background:var(--bk-surface);color:var(--bk-ink);padding:.75rem .45rem .45rem}
.t4di-list h3{padding:.5rem .8rem 0;font-family:var(--bk-font-display);font-weight:900;font-size:1.75rem;line-height:1.4}
.t4di li button{display:flex;align-items:center;gap:.8rem;width:100%;min-height:4.1rem;padding-inline:.6rem .8rem;border-radius:1.4rem;text-align:var(--t4-side,start)}
.t4di li i{display:grid;place-items:center;flex:none;width:1.75rem;height:1.75rem;border-radius:50%;box-shadow:inset 0 0 0 2px color-mix(in srgb,var(--bk-ink) 45%,transparent);transition:background-color .2s}
.t4di li [aria-pressed=true] i{background:var(--bk-primary);color:var(--bk-on-primary);box-shadow:none}
.t4di li button:disabled i{visibility:hidden}
.t4di-thumb{position:relative;width:3.3rem;height:3.3rem;flex:none;border-radius:.95rem;overflow:hidden}
.t4di-thumb:has([data-name-letter]){background:var(--bk-surface-alt)}
.t4di-name{flex:1;min-width:0;font-weight:600;font-size:1.0625rem;line-height:1.45}
.t4di li [aria-pressed=false] :is(.t4di-name,small){color:var(--bk-ink-soft)}
.t4di li [aria-pressed=false] .t4di-thumb{opacity:.45}
.t4di li [data-t4-price]{font-family:var(--bk-font-display);font-weight:800;font-size:1.15rem;white-space:nowrap}
.t4di li [data-t4-price] small{font-size:.6em;font-weight:600}
.t4di li s{display:none}
.t4di li button>small{font-size:.9375rem;font-weight:500}
.t4di-go{display:flex;align-items:center;justify-content:space-between;gap:1rem;width:100%;min-height:3.75rem;margin-top:.5rem;padding-inline:1.4rem;border-radius:1.55rem;background:var(--bk-primary);color:var(--bk-on-primary);font-family:var(--bk-font-display);font-weight:800;font-size:1.125rem;line-height:1.4;text-align:start;transition:scale .15s}
.t4di-go bdi{flex:none}
.t4di-go:active{scale:.985}
.t4di-go:disabled{background:var(--bk-surface-alt);color:var(--bk-ink-soft)}
@keyframes t4di-roll{from{transform:translateX(-70%) rotate(-150deg);opacity:0}}
@media (min-width:900px){
.t4di{--lap:3rem}
div:has(>[data-section-type=piece_story])+div .t4di{margin-top:5rem}
.t4di-cloth .t4di-tall{display:none}.t4di-cloth .t4di-wide{display:block}
.t4di-in{display:grid;grid-template-columns:minmax(0,27rem) minmax(0,1fr);grid-template-areas:"h p" "t p" "l p";grid-template-rows:auto auto 1fr;column-gap:4rem;align-items:center;max-width:84rem;margin-inline:auto;padding:7rem 2.5rem 5rem}
.t4di h2{grid-area:h;padding:0;font-size:${titleSize("clamp(3.5rem,5vw,5rem)", "27rem")}}.t4di-tabs{grid-area:t;padding:0;flex-wrap:wrap}
.t4di-plate{grid-area:p;width:min(100%,43rem,84svh);margin:0 auto}
.t4di-list{grid-area:l;align-self:start;margin:1.25rem 0 0}
}
@media (prefers-reduced-motion:reduce){.t4di-plate{animation:none}}
[data-bk-motion=reduce] .t4di-plate{animation:none}
`;
