import { LABEL_CSS } from "./styles";

/** The lit back of a shelf and its metal front edge. */
export const SHELF_WALL = "linear-gradient(color-mix(in srgb,var(--bk-ink) 9%,var(--bk-surface-alt)),var(--bk-surface-alt) 22%)";
export const SHELF_EDGE =
  "linear-gradient(color-mix(in srgb,var(--bk-ink) 26%,var(--bk-surface-alt)),color-mix(in srgb,var(--bk-ink) 8%,var(--bk-surface)) 14%,color-mix(in srgb,var(--bk-ink) 4%,var(--bk-surface)) 80%,color-mix(in srgb,var(--bk-ink) 20%,var(--bk-surface)))";

export const SHELVES_CSS = `${LABEL_CSS}
.t4sh{background:var(--bk-surface);color:var(--bk-ink);padding-block:1.5rem 2.5rem;overflow:hidden}
.t4sh>h2{font-family:var(--bk-font-display);font-weight:900;font-size:clamp(2.1rem,9.5vw,3.75rem);line-height:1.25;padding-inline:1rem;margin-bottom:.35rem}
.t4sh-shelf{position:relative;padding-top:1.35rem}
.t4sh-top{display:flex;align-items:baseline;justify-content:space-between;gap:1rem;padding-inline:1rem}
.t4sh-top h3{font-family:var(--bk-font-display);font-weight:800;font-size:1.45rem;line-height:1.5}
.t4sh-top a{display:inline-flex;align-items:center;min-height:2.75rem;font-weight:600;color:var(--bk-primary);white-space:nowrap}
/* the row paints the shelf itself, its lit back wall and its metal edge, so
   it runs on past the last thing on it; goods and labels stand in front */
.t4sh-row{--w:38vw;--h:calc(var(--w)*1.02);position:relative;display:flex;margin-top:.35rem;padding-inline:.5rem;overflow-x:auto;scroll-snap-type:x proximity;scroll-padding-inline:.5rem;scrollbar-width:none;background:${SHELF_WALL} 0 0/100% var(--h) no-repeat,${SHELF_EDGE} 0 var(--h)/100% 2.5rem no-repeat,linear-gradient(color-mix(in srgb,var(--bk-ink) 16%,var(--bk-surface)),var(--bk-surface)) 0 calc(var(--h) + 2.5rem)/100% .5rem no-repeat}
.t4sh-row::-webkit-scrollbar{display:none}
.t4sh-item{position:relative;flex:0 0 var(--w);scroll-snap-align:start;display:flex;flex-direction:column}
.t4sh-shot{position:relative;height:var(--h)}
.t4sh-shot img{mix-blend-mode:multiply;filter:brightness(1.06);padding:1rem .4rem 0;object-position:50% 100%}
.t4sh-edge{height:2.5rem;display:grid;place-items:center}
.t4sh-edge .t4m-label{font-size:1.2rem;box-shadow:0 1px 2px rgb(0 0 0/.25)}
.t4sh-under{display:flex;flex-wrap:wrap;justify-content:space-between;gap:.35rem .4rem;padding:.9rem .5rem 0;flex:1;align-content:start}
.t4sh-under h4{flex:1 1 4.5rem;font-weight:500;font-size:.95rem;line-height:1.5}
.t4sh-under h4 a::after{content:"";position:absolute;inset:0}
.t4sh-under .t4m-act{position:relative;z-index:1}
.t4sh .t4m-act :is([data-catalog-add],[data-catalog-stepper],[data-catalog-stepper] button){border-radius:.65rem}
.t4sh .t4m-act>a{display:inline-flex;align-items:center;min-height:2.75rem;padding-inline:.9rem;border-radius:.65rem;background:var(--bk-primary);color:var(--bk-on-primary);font-weight:700}
.t4sh-gone .t4sh-shot{opacity:.35}
@media (min-width:900px){.t4sh{padding-block:3rem 4rem}.t4sh>*{max-width:80rem;margin-inline:auto}.t4sh>h2,.t4sh-top{padding-inline:2rem}.t4sh-row{--w:15.5rem;padding-inline:1.5rem}.t4sh-shelf{padding-bottom:1rem}.t4sh-top h3{font-size:1.9rem}}
`;
