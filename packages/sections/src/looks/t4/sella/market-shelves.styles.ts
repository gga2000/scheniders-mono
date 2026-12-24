import { LABEL_CSS } from "./styles";

export const SHELVES_CSS = `${LABEL_CSS}
.t4sh{background:var(--bk-surface);color:var(--bk-ink);padding-block:1.5rem 2.5rem;overflow:hidden}
.t4sh>h2{font-family:var(--bk-font-display);font-weight:900;font-size:clamp(2.1rem,9.5vw,3.75rem);line-height:1.25;padding-inline:1rem;margin-bottom:.35rem}
.t4sh-shelf{position:relative;padding-top:1.35rem}
.t4sh-top{display:flex;align-items:baseline;justify-content:space-between;gap:1rem;padding-inline:1rem}
.t4sh-top h3{font-family:var(--bk-font-display);font-weight:800;font-size:1.45rem;line-height:1.5}
.t4sh-top a{display:inline-flex;align-items:center;min-height:2.75rem;font-weight:600;color:var(--bk-primary);white-space:nowrap}
.t4sh-row{position:relative;display:flex;gap:.25rem;overflow-x:auto;scroll-snap-type:x proximity;scroll-padding-inline:1rem;padding-inline:1rem;scrollbar-width:none}
.t4sh-row::-webkit-scrollbar{display:none}
.t4sh-item{position:relative;flex:0 0 37vw;max-width:12rem;scroll-snap-align:start;display:flex;flex-direction:column}
.t4sh-shot{position:relative;aspect-ratio:1;margin-bottom:-.55rem}
.t4sh-shot img{mix-blend-mode:multiply}
.t4sh-edge{position:relative;height:2.6rem;margin-inline:-.25rem;background:linear-gradient(color-mix(in srgb,var(--bk-ink) 13%,var(--bk-surface)),color-mix(in srgb,var(--bk-ink) 5%,var(--bk-surface)) 18%,color-mix(in srgb,var(--bk-ink) 12%,var(--bk-surface)));display:grid;place-items:center;box-shadow:0 .6rem .7rem -.5rem color-mix(in srgb,var(--bk-ink) 30%,transparent)}
.t4sh-item:first-child .t4sh-edge{margin-inline-start:-1rem}
.t4sh-item:last-child .t4sh-edge{margin-inline-end:-50vw;padding-inline-end:50vw}
.t4sh-edge .t4m-label{font-size:1.2rem;box-shadow:0 1px 2px rgb(0 0 0/.25)}
.t4sh-under{display:flex;flex-direction:column;gap:.5rem;padding:.75rem .25rem 0;flex:1}
.t4sh-under h4{font-weight:500;font-size:.975rem;line-height:1.5;flex:1}
.t4sh-under h4 a::after{content:"";position:absolute;inset:0}
.t4sh-under .t4m-act{position:relative;z-index:1;align-self:flex-start}
.t4sh .t4m-act :is([data-catalog-add],[data-catalog-stepper],[data-catalog-stepper] button){border-radius:.65rem}
.t4sh .t4m-act>a{display:inline-flex;align-items:center;min-height:2.75rem;padding-inline:.9rem;border-radius:.65rem;background:var(--bk-primary);color:var(--bk-on-primary);font-weight:700}
.t4sh-gone .t4sh-shot{opacity:.35}
@media (min-width:900px){.t4sh{padding-block:3rem 4rem}.t4sh>*{max-width:80rem;margin-inline:auto}.t4sh>h2,.t4sh-top,.t4sh-row{padding-inline:2rem}.t4sh-item{flex-basis:15.5rem;max-width:none}.t4sh-item:first-child .t4sh-edge{margin-inline-start:-2rem}.t4sh-shelf{overflow:hidden;padding-bottom:1rem}.t4sh-top h3{font-size:1.9rem}}
`;
