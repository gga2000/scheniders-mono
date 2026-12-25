import { titleSize } from "../shell/title-size";

export const DOILY_STEPS_CSS = `
.t4ds{background:var(--bk-surface);color:var(--bk-ink);padding:4rem 1rem 3rem;overflow:hidden}
.t4ds h2{font-family:var(--bk-font-display);font-weight:800;font-size:${titleSize("clamp(3rem,14vw,6.5rem)", "91vw")};line-height:1.08;text-align:center;text-wrap:balance}
.t4ds ol{display:grid;max-width:26rem;margin:2rem auto 0}
.t4ds li{position:relative;width:17.25rem;aspect-ratio:1;display:grid;place-content:center;justify-items:center;text-align:center;color:var(--bk-surface-alt)}
.t4ds li+li{margin-top:-2.75rem}
.t4ds li:nth-child(odd){justify-self:start;z-index:1}
.t4ds li:nth-child(even){justify-self:end;color:var(--bk-secondary);z-index:2}
.t4ds li:nth-child(3n){color:var(--bk-primary)}
.t4ds svg{position:absolute;inset:0;width:100%;height:100%;filter:drop-shadow(0 .8rem .9rem color-mix(in srgb,var(--bk-dark) 26%,transparent))}
.t4ds li>*{position:relative}
.t4ds li>svg{position:absolute}
.t4ds li>:not(svg){color:var(--bk-primary-text)}
.t4ds li:nth-child(even)>:not(svg){color:var(--bk-primary-on-secondary)}
.t4ds li:nth-child(3n)>:not(svg){color:var(--bk-surface-alt-on-primary)}
.t4ds li>b{font-family:var(--bk-font-display);font-weight:800;font-size:3.6rem;line-height:1}
.t4ds li:nth-child(3n)>b{color:var(--bk-secondary-on-primary)}
.t4ds h3{font-family:var(--bk-font-display);font-weight:800;font-size:1.5rem;line-height:1.3;max-width:12rem;text-wrap:balance}
.t4ds p{margin-top:.2rem;font-size:.9688rem;font-weight:500;line-height:1.6;max-width:11.5rem;text-wrap:balance}
@supports (animation-timeline:view()){@media (prefers-reduced-motion:no-preference){.t4ds svg{animation:t4ds-turn linear both;animation-timeline:view()}}}
[data-bk-motion=reduce] .t4ds svg{animation:none}
@keyframes t4ds-turn{from{rotate:-26deg}to{rotate:26deg}}
@media (min-width:900px){.t4ds{padding:6.5rem 2.5rem 5rem}.t4ds ol{display:flex;justify-content:center;max-width:78rem;margin-top:3rem}.t4ds li{width:25rem;flex:0 1 25rem}.t4ds li+li{margin-top:0;margin-inline-start:-2.25rem}.t4ds li:nth-child(even){translate:0 3rem}.t4ds li>b{font-size:5rem}.t4ds h3{font-size:2rem;max-width:16rem}.t4ds p{font-size:1.125rem;max-width:15rem}}
`;
