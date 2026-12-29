import { titleLines } from "../shell/title-size";
import { DRIP, SCALLOP_CARD } from "./styles";

export const SINIYA_STORY_CSS = `
.t4s-st{--d:6rem;position:relative;margin-top:2.5rem;padding-bottom:var(--d);background:linear-gradient(var(--bk-primary) 0 0) 0 0/100% calc(100% - var(--d) + 1px) no-repeat;color:var(--bk-surface-alt-on-primary);text-align:center}
.t4s-st::after{content:"";position:absolute;inset-inline:0;bottom:0;height:var(--d);background:var(--bk-primary);-webkit-mask:${DRIP} 0 0/21rem auto repeat-x;mask:${DRIP} 0 0/21rem auto repeat-x;pointer-events:none}
/* it runs down over whatever comes next: the cloth, or the amber table */
div:has(>[data-section-type=piece_story]):has(+div>[data-section-type=guest_table]) .t4s-st{background-color:var(--bk-secondary)}
div:has(>[data-section-type=piece_story]):has(+div .t4gt){margin-bottom:-1px}
div:has(>[data-section-type=piece_story])+div .t4gt{padding-top:2.5rem}
.t4s-st-in{display:grid;justify-items:center;gap:2rem;max-width:62rem;margin-inline:auto;padding:3.5rem 1.25rem 2.5rem}
.t4s-st h2{font-weight:700;font-size:1.0625rem;margin-bottom:-1.25rem}
.t4s-st-lead{font-family:var(--bk-font-display);font-weight:800;font-size:clamp(1.7rem,7.6vw,3.9rem);line-height:1.38;color:var(--bk-secondary-on-primary);text-wrap:balance}
.t4s-st ul{display:flex;flex-wrap:wrap;justify-content:center;gap:1.75rem 1.5rem}
.t4s-st li{display:grid;align-content:start;justify-items:center;gap:.75rem;width:9.75rem;line-height:1.65}
.t4s-st li:has(>p:only-child){align-content:center}
.t4s-st-doily{position:relative;display:grid;place-items:center;width:8.75rem;aspect-ratio:1;color:var(--bk-secondary)}
.t4s-st-doily svg{position:absolute;inset:0;width:100%;height:100%}
.t4s-st-doily b{position:relative;max-width:6.5rem;color:var(--bk-primary-on-secondary);font-family:var(--bk-font-display);font-weight:800;font-size:1.5rem;line-height:${titleLines(1.15)};text-wrap:balance}
.t4s-st-doily[data-long] b{font-size:1.12rem}
.t4s-st-doily[data-card]{--bump:1.4rem;width:100%;aspect-ratio:auto;padding:1.5rem 1rem}
.t4s-st-doily[data-card]::before{content:"";position:absolute;inset:0;background:currentColor;-webkit-mask:${SCALLOP_CARD};mask:${SCALLOP_CARD}}
.t4s-st li:nth-child(odd) .t4s-st-doily{rotate:-6deg}
.t4s-st li:nth-child(even) .t4s-st-doily{rotate:5deg}
.t4s-st-disc{position:relative;width:8.75rem;aspect-ratio:1;border-radius:50%;overflow:hidden}
.t4s-st li>b{font-family:var(--bk-font-display);font-weight:800;font-size:1.2rem}
.t4s-st .t4st-more{display:grid;gap:1rem;width:100%;max-width:38rem;line-height:1.9;font-size:1.0625rem}
.t4s-st dl{display:grid;gap:.4rem}
.t4s-st dl>div{display:flex;justify-content:center;gap:.75rem}
.t4s-st dt{font-weight:700;color:var(--bk-secondary-on-primary)}
@media (min-width:900px){.t4s-st{margin-top:5rem}.t4s-st-in{gap:3rem;padding-block:6rem 4rem}.t4s-st ul{gap:2rem 4rem}.t4s-st li{width:13rem;font-size:1.0625rem}.t4s-st-doily:not([data-card]),.t4s-st-disc{width:11.5rem}.t4s-st-doily b{max-width:8.5rem;font-size:1.9rem}.t4s-st-doily[data-card] b{max-width:none}.t4s-st-doily[data-long] b{font-size:1.4rem}}
`;
