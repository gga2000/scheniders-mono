export const PEN_TEST_CSS = `
.t4pt{position:relative;background:var(--bk-primary);color:var(--bk-on-primary);padding:3.75rem 1rem 3.25rem}
.t4pt h2{font-family:var(--bk-font-display);font-weight:800;font-size:clamp(2.9rem,13.5vw,6rem);line-height:1.12;text-wrap:balance}
.t4pt-words p{margin-top:.5rem;font-size:1.0625rem;line-height:1.75;max-width:30rem}
.t4pt-pad{--ink:var(--bk-primary);--r:2.35rem;position:relative;height:calc(var(--r)*7.5);margin-top:1.75rem;background:repeating-linear-gradient(transparent 0 calc(var(--r) - 1px),color-mix(in srgb,var(--bk-primary) 24%,var(--bk-surface)) calc(var(--r) - 1px) var(--r)) 0 .6rem,var(--bk-surface);color:var(--bk-ink);rotate:-1deg;box-shadow:0 1.6rem 1.8rem -1.2rem rgb(0 0 0/.55);clip-path:inset(-1rem -1rem -3rem)}
.t4pt-pad::before{content:"";position:absolute;z-index:1;inset-inline:0;top:0;height:1.1rem;background:var(--bk-secondary)}
.t4pt-pad[data-ink=secondary]{--ink:var(--bk-secondary)}
.t4pt-pad[data-ink=accent]{--ink:var(--bk-accent)}
.t4pt-pad[data-ink=ink]{--ink:var(--bk-ink)}
.t4pt-pad canvas{position:absolute;inset:1.1rem 0 0;width:100%;height:calc(100% - 1.1rem);pointer-events:none}
.t4pt-pad canvas[data-writing]{pointer-events:auto;touch-action:none;cursor:crosshair}
.t4pt-pad svg{position:absolute;inset:1.1rem 0 3.25rem;width:100%;height:calc(100% - 4.35rem);fill:none;stroke:var(--ink);stroke-width:3.4;stroke-linecap:round;transition:stroke .3s}
.t4pt-pad[data-tool=pencil] svg{stroke-width:1.8;opacity:.75}
.t4pt-pad[data-tool=marker] svg{stroke-width:13;mix-blend-mode:multiply}
.t4pt-pad path{stroke-dasharray:1.02}
.t4pt-start{position:absolute;inset:0;display:grid;place-items:end center;width:100%;padding-bottom:.85rem}
.t4pt-start span{display:inline-flex;align-items:center;min-height:2.75rem;padding-inline:1.4rem;border-radius:.3rem;background:var(--bk-ink);color:var(--bk-surface);font-family:var(--bk-font-display);font-weight:700;font-size:1.0625rem}
.t4pt-wipe{position:absolute;z-index:1;bottom:.25rem;inset-inline-end:.75rem;min-height:2.75rem;padding-inline:.5rem;font-weight:600;text-decoration:underline;text-underline-offset:.35em}
.t4pt-box{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.75rem 1rem;margin-top:1.6rem}
.t4pt-tools{display:grid;grid-template-columns:repeat(3,1fr);gap:.5rem;width:100%}
.t4pt-tools button{display:grid;justify-items:center;gap:.6rem;padding:.9rem .25rem .75rem;border-radius:.3rem;background:color-mix(in srgb,var(--bk-on-primary) 13%,transparent);font-weight:700;font-size:1rem;transition:background-color .2s,color .2s}
.t4pt-tools button[aria-pressed=true]{background:var(--bk-accent);color:var(--bk-on-accent)}
.t4pt-tools i{display:block;width:70%;height:1.1rem;display:grid;place-items:center}
.t4pt-tools i::before{content:"";width:100%;height:.22rem;border-radius:9rem 1rem 1rem 9rem;background:currentColor;clip-path:polygon(0 0,100% 40%,100% 60%,0 100%)}
.t4pt-tools [data-tool=pencil] i::before{height:.13rem;clip-path:none;opacity:.8}
.t4pt-tools [data-tool=marker] i::before{height:.7rem;clip-path:none;border-radius:.15rem}
.t4pt-inks{display:flex;gap:.15rem;margin-inline-start:-.35rem}
.t4pt-inks button{position:relative;width:3rem;height:3rem}
.t4pt-inks button::before{content:"";position:absolute;inset:.5rem;border-radius:50%;background-color:var(--c);box-shadow:0 0 0 2px var(--bk-surface)}
.t4pt-inks button[aria-pressed=true]::before{box-shadow:0 0 0 3px var(--bk-primary),0 0 0 6px var(--bk-surface)}
.t4pt-inks [data-ink=primary]{--c:var(--bk-primary)}
.t4pt-inks [data-ink=secondary]{--c:var(--bk-secondary)}
.t4pt-inks [data-ink=accent]{--c:var(--bk-accent)}
.t4pt-inks [data-ink=ink]{--c:var(--bk-ink)}
.t4pt-go{display:inline-flex;align-items:center;min-height:3.1rem;padding-inline:1.4rem;border-radius:.3rem;background:var(--bk-surface);color:var(--bk-ink);font-family:var(--bk-font-display);font-weight:700;font-size:1.1rem}
@supports (animation-timeline:view()){@media (prefers-reduced-motion:no-preference){.t4pt-pad path{animation:t4pt-draw linear both;animation-timeline:view();animation-range:entry 60% cover 58%}}}
[data-bk-motion=reduce] .t4pt-pad path{animation:none}
@keyframes t4pt-draw{from{stroke-dashoffset:1.02}to{stroke-dashoffset:0}}
@media (min-width:900px){.t4pt{display:grid;grid-template-columns:minmax(20rem,1fr) 1.7fr;grid-template-rows:auto 1fr;gap:1.5rem 5rem;padding:6.5rem max(2.5rem,calc((100% - 76rem)/2))}.t4pt-pad{grid-column:2;grid-row:1/span 2;margin:0;--r:2.9rem;height:calc(var(--r)*9.5)}.t4pt-words p{font-size:1.25rem}.t4pt-box{align-self:end;margin:0;gap:1.25rem}.t4pt-tools{gap:.75rem}}
@media (prefers-reduced-motion:reduce){.t4pt-pad svg,.t4pt-tools button{transition:none}}
`;
