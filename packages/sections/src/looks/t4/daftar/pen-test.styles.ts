// The sheet is a photo: the words and the canvas lie on the part of it that
// is blank paper (its pen lies at the lower right, so on a phone the button
// keeps to the left), and its marigold table runs on to the edges of the page.
export const PEN_TEST_CSS = `
.t4pt{--desk:#f3a20f;--wide:max(112vw,30rem);position:relative;overflow:clip;background:var(--desk);color:#33101a;padding:2rem 0 2.75rem}
.t4pt-photo{position:absolute;top:0;left:50%;width:var(--wide);aspect-ratio:3/4.3;translate:-50% 0;-webkit-mask:linear-gradient(#000 88%,transparent);mask:linear-gradient(#000 88%,transparent)}
.t4pt-wide{display:none}
.t4pt-sheet{position:relative;box-sizing:border-box;width:var(--wide);aspect-ratio:3/4.3;margin:-2rem calc(50% - var(--wide)/2) 0;padding:calc(var(--wide)*.19) calc(var(--wide)*.145) calc(var(--wide)*.145);display:flex;flex-direction:column}
.t4pt h2{position:relative;font-family:var(--bk-font-display);font-weight:900;font-size:clamp(3rem,15.5vw,5rem);line-height:1.15;color:var(--bk-primary);text-wrap:balance}
.t4pt-sheet p{position:relative;font-size:1.0625rem;line-height:1.7}
.t4pt-pad{--ink:var(--bk-primary);position:relative;flex:1;min-height:12rem}
.t4pt-pad[data-ink=blue]{--ink:#1b3f8f}
.t4pt-pad[data-ink=green]{--ink:#1d5a41}
.t4pt-pad[data-ink=black]{--ink:#1c1418}
.t4pt-pad canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;mix-blend-mode:multiply}
.t4pt-pad canvas[data-writing]{pointer-events:auto;touch-action:none;cursor:crosshair}
.t4pt-pad svg{position:absolute;inset:4% 0 auto;width:100%;height:62%;fill:none;stroke:var(--ink);stroke-width:3.4;stroke-linecap:round;transition:stroke .3s;mix-blend-mode:multiply}
.t4pt-pad path{stroke-dasharray:1.02}
.t4pt-start{position:absolute;inset:0;display:grid;align-items:end;justify-items:left;width:100%;padding-bottom:.25rem}
.t4pt-start span{display:inline-flex;align-items:center;min-height:3rem;padding-inline:1.4rem;border-radius:var(--bk-radius-button,.75rem);background:var(--bk-primary);color:var(--bk-on-primary);font-weight:700;font-size:1.0625rem}
.t4pt-wipe{position:absolute;z-index:1;bottom:.25rem;left:0;min-height:2.75rem;font-weight:700;text-decoration:underline;text-underline-offset:.35em}
.t4pt-box{position:relative;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.75rem 1rem;padding-inline:1.1rem}
.t4pt-inks{display:flex;margin-inline-start:-.4rem}
.t4pt-inks button{position:relative;width:3.1rem;height:3.1rem}
.t4pt-inks button::before{content:"";position:absolute;inset:.5rem;border-radius:50%;background-color:var(--c);transition:box-shadow .2s}
.t4pt-inks button[aria-pressed=true]::before{box-shadow:0 0 0 3px var(--desk),0 0 0 6px var(--c)}
.t4pt-inks [data-ink=wine]{--c:var(--bk-primary)}
.t4pt-inks [data-ink=blue]{--c:#1b3f8f}
.t4pt-inks [data-ink=green]{--c:#1d5a41}
.t4pt-inks [data-ink=black]{--c:#1c1418}
.t4pt-go{display:inline-flex;align-items:center;min-height:3.1rem;font-weight:800;font-size:1.125rem;text-decoration:underline;text-decoration-thickness:.12em;text-underline-offset:.4em}
@supports (animation-timeline:view()){@media (prefers-reduced-motion:no-preference){.t4pt-pad path{animation:t4pt-draw linear both;animation-timeline:view();animation-range:entry 60% cover 58%}}}
[data-bk-motion=reduce] .t4pt-pad path{animation:none}
@keyframes t4pt-draw{from{stroke-dashoffset:1.02}to{stroke-dashoffset:0}}
@media (min-width:760px){
.t4pt{padding:0}
.t4pt-photo,.t4pt-sheet{width:100%;left:0;translate:none;margin:0;aspect-ratio:2000/1123}
.t4pt-photo{-webkit-mask:none;mask:none}
.t4pt-tall{display:none}.t4pt-wide{display:block}
.t4pt-sheet{padding:7.5% 16.5% 8.5% 15.5%}
.t4pt h2{font-size:clamp(3.2rem,7.6vw,8.5rem);line-height:1.1}
.t4pt-pad{min-height:0}
.t4pt-pad svg{inset:0 auto auto;inset-inline-start:0;width:62%;height:74%}
.t4pt-start{justify-items:start}.t4pt-wipe{left:auto;inset-inline-start:0}
.t4pt-start span{min-height:3.4rem;font-size:1.1875rem;padding-inline:1.9rem}
.t4pt-box{--desk:var(--bk-surface);position:absolute;bottom:14%;inset-inline-end:16.5%;padding:0;gap:1.5rem}
}
@media (prefers-reduced-motion:reduce){.t4pt-pad svg,.t4pt-inks button::before{transition:none}}
`;
