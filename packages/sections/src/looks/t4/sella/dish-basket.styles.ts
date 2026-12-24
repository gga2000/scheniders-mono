export const DISH_BASKET_CSS = `
.t4di{background:var(--bk-primary);color:var(--bk-on-primary);overflow:hidden}
.t4di-in{padding:3.25rem 0 0}
.t4di h2{padding-inline:1rem;font-family:var(--bk-font-display);font-weight:900;font-size:clamp(2.5rem,11.5vw,5rem);line-height:1.18;text-wrap:balance}
.t4di-tabs{display:flex;gap:1.35rem;overflow-x:auto;padding-inline:1rem;margin-top:.5rem;scrollbar-width:none}
.t4di-tabs::-webkit-scrollbar{display:none}
.t4di-tabs button{flex:none;min-height:3rem;font-weight:700;font-size:1.125rem;border-bottom:.25rem solid transparent;opacity:.82;transition:border-color .25s,opacity .25s}
.t4di-tabs button[aria-pressed=true]{border-color:var(--bk-secondary);opacity:1}
.t4di-plate{position:relative;width:min(88vw,24rem);aspect-ratio:1;margin:1.5rem auto -4.5rem;z-index:1;filter:drop-shadow(0 1.4rem 1.3rem rgb(0 0 0/.38));animation:t4di-roll .8s cubic-bezier(.16,1,.3,1)}
.t4di-list{position:relative;background:var(--bk-surface);color:var(--bk-ink);padding:5.25rem 1rem 1.25rem}
.t4di-list h3{font-family:var(--bk-font-display);font-weight:900;font-size:1.75rem;line-height:1.4}
.t4di li+li{border-top:1px solid var(--bk-divider)}
.t4di li button{display:flex;align-items:center;gap:.7rem;width:100%;min-height:3.9rem;text-align:var(--t4-side,start)}
.t4di li i{display:grid;place-items:center;flex:none;width:1.7rem;height:1.7rem;border-radius:.4rem;box-shadow:inset 0 0 0 2px var(--bk-ink-soft);transition:background-color .2s}
.t4di li [aria-pressed=true] i{background:var(--bk-primary);color:var(--bk-on-primary);box-shadow:none}
.t4di li button:disabled i{visibility:hidden}
.t4di-thumb{position:relative;width:3rem;height:3rem;flex:none}
.t4di-thumb img{mix-blend-mode:multiply;filter:brightness(1.08)}
.t4di-name{flex:1;min-width:0;font-weight:600;font-size:1.0625rem;line-height:1.45}
.t4di li [aria-pressed=false] :is(.t4di-name,small){color:var(--bk-ink-soft)}
.t4di li [aria-pressed=false] .t4di-thumb{opacity:.45}
.t4di li [data-t4-price]{font-weight:700;white-space:nowrap}
.t4di li [data-t4-price] small{font-size:.7em;font-weight:500}
.t4di li s{display:none}
.t4di li button>small{font-size:.875rem;font-weight:500}
.t4di-go{display:flex;align-items:center;justify-content:space-between;gap:1rem;width:100%;min-height:3.75rem;margin-top:.75rem;padding-inline:1.15rem;border-radius:.65rem;background:var(--bk-secondary);color:var(--bk-on-secondary);font-family:var(--bk-font-display);font-weight:800;font-size:1.15rem;transition:scale .15s}
.t4di-go:active{scale:.985}
.t4di-go:disabled{background:var(--bk-surface-alt);color:var(--bk-ink-soft)}
@keyframes t4di-roll{from{transform:translateX(-70%) rotate(-150deg);opacity:0}}
@media (min-width:900px){
.t4di-in{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);grid-template-areas:"h l" "t l" "p l";grid-template-rows:auto auto 1fr;column-gap:4rem;max-width:80rem;margin-inline:auto;padding:4.5rem 2rem}
.t4di h2{grid-area:h;padding:0}.t4di-tabs{grid-area:t;padding:0;flex-wrap:wrap}
.t4di-plate{grid-area:p;width:min(100%,34rem);margin:2rem auto -8rem}
.t4di-list{grid-area:l;align-self:center;border-radius:.65rem;padding:1.5rem 1.75rem 1.75rem}
}
@media (prefers-reduced-motion:reduce){.t4di-plate{animation:none}}
[data-bk-motion=reduce] .t4di-plate{animation:none}
`;
