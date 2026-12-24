export const BASKET_LIST_CSS = `
.t4bl{position:relative;color:var(--bk-ink);padding:3rem 1rem 2.5rem;overflow:hidden;background:var(--bk-surface-alt);isolation:isolate}
.t4bl-photo{position:absolute;inset:0;z-index:-1}
.t4bl-pad{position:relative;max-width:27rem;margin-inline:auto;background:var(--bk-surface);box-shadow:0 1.6rem 2.6rem -1rem rgb(0 0 0/.55),0 .15rem .4rem rgb(0 0 0/.2);rotate:-1.4deg;padding:2.6rem 0 0;--row:3.15rem}
.t4bl-pad::before{content:"";position:absolute;top:.85rem;left:50%;translate:-50% 0;width:.95rem;height:.95rem;border-radius:50%;background:var(--bk-ink);opacity:.85;box-shadow:inset 0 .2rem .25rem rgb(0 0 0/.6)}
.t4bl h1{font-family:var(--bk-font-display);font-weight:900;font-size:clamp(2.2rem,10.4vw,3.1rem);line-height:1.22;padding-inline:3.4rem 1rem;text-wrap:balance}
.t4bl-sheet{position:relative;margin-top:.9rem;background:repeating-linear-gradient(transparent 0 calc(var(--row) - 1px),color-mix(in srgb,var(--bk-primary) 32%,transparent) calc(var(--row) - 1px) var(--row))}
.t4bl-pad::after{content:"";position:absolute;inset-block:0 3.75rem;inset-inline-start:2.85rem;width:1px;background:var(--bk-accent);opacity:.7}
.t4bl-line{display:flex;align-items:center;gap:.6rem;height:var(--row);padding-inline:.35rem .6rem}
.t4bl-line>button:first-child{flex:none;width:2.4rem;height:var(--row);display:grid;place-items:center;color:var(--bk-ink-soft)}
.t4bl-thumb{position:relative;width:2.35rem;height:2.35rem;flex:none}
.t4bl-thumb img{mix-blend-mode:multiply}
.t4bl-what{flex:1;min-width:0;font-weight:600;font-size:1.05rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.t4bl-what small{font-weight:500;color:var(--bk-ink-soft);font-size:.8125rem}
.t4bl-miss .t4bl-what{text-decoration:line-through;color:var(--bk-ink-soft)}
.t4bl-line [data-t4-price]{font-weight:700;font-size:.95rem;white-space:nowrap}
.t4bl-line [data-t4-price] small{font-size:.7em}
.t4bl-line s{display:none}
.t4bl-say{font-size:.875rem;font-weight:600;color:var(--bk-danger);white-space:nowrap}
.t4bl-new{display:flex;align-items:center;height:var(--row);padding-inline:3.4rem .5rem;gap:.5rem}
.t4bl-new input{flex:1;min-width:0;background:none;border:0;outline:0;font-size:1.05rem;font-weight:600;height:100%;color:var(--bk-ink)}
.t4bl-new input::placeholder{color:var(--bk-ink-soft);font-weight:500}
.t4bl-new:focus-within{box-shadow:inset 0 -3px var(--bk-primary)}
.t4bl-new button{width:2.75rem;height:2.75rem;display:grid;place-items:center;color:var(--bk-primary)}
.t4bl-tries{display:flex;flex-wrap:wrap;gap:.4rem;padding:.85rem 1rem 1rem 1rem;padding-inline-start:3.4rem}
.t4bl-tries button{min-height:2.75rem;padding-inline:.85rem;border-radius:.65rem;background:var(--bk-surface-alt);font-weight:600;font-size:.95rem}
.t4bl-tries button:hover{background:color-mix(in srgb,var(--bk-primary) 16%,var(--bk-surface))}
.t4bl-go{display:flex;align-items:center;justify-content:space-between;gap:1rem;width:100%;min-height:3.75rem;padding-inline:1.15rem;background:var(--bk-primary);color:var(--bk-on-primary);font-family:var(--bk-font-display);font-weight:800;font-size:1.15rem;transition:background-color .2s}
.t4bl-go:disabled{background:color-mix(in srgb,var(--bk-ink) 12%,var(--bk-surface));color:var(--bk-ink-soft)}
@media (min-width:900px){.t4bl{padding:5rem 2rem;min-height:calc(100svh - 7rem);display:grid;align-items:center}.t4bl-pad{width:31rem;max-width:none;margin-inline:max(4vw,calc((100% - 76rem)/2)) auto}.t4bl h1{font-size:3.4rem}}
`;
