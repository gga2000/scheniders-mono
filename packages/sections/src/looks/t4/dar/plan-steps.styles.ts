import { titleLines, titleSize } from "../shell/title-size";

export const PLAN_STEPS_CSS = `
.t4ps{background:var(--bk-surface-alt);color:var(--bk-ink);padding:4rem 1.25rem 3rem}
.t4ps h2{font-family:var(--bk-font-display);font-weight:700;font-size:${titleSize("clamp(3rem,14.5vw,6.5rem)", "89vw")};line-height:${titleLines(1.12)};text-wrap:balance;max-width:14ch}
.t4ps-plan{display:block;width:100%;height:auto;max-width:36rem;margin-block:2rem 1.5rem;margin-inline:auto}
.t4ps-plan text{font-family:var(--bk-font-display);font-size:18px;font-weight:700;fill:var(--bk-on-primary);stroke:none;text-anchor:middle}
.t4ps-living{fill:var(--bk-surface)}
.t4ps-bed{fill:color-mix(in srgb,var(--bk-secondary) 26%,var(--bk-surface-alt))}
.t4ps-dine{fill:var(--bk-accent)}
.t4ps-route{stroke:var(--bk-primary);stroke-width:3;stroke-linecap:round;stroke-dasharray:1 9}
.t4ps-dot{fill:var(--bk-primary);stroke:none}
.t4ps ol{display:grid;gap:0;max-width:34rem}
.t4ps li{display:grid;grid-template-columns:2.25rem 1fr;gap:.15rem .5rem;padding-block:1.15rem;border-top:1px solid color-mix(in srgb,var(--bk-ink) 22%,transparent)}
.t4ps li>b{color:color-mix(in srgb,var(--bk-primary-display) 68%,var(--bk-ink));font-family:var(--bk-font-display);font-weight:700;font-size:1.5rem;line-height:1.3;font-variant-numeric:tabular-nums}
.t4ps li h3{font-family:var(--bk-font-display);font-weight:700;font-size:1.5rem;line-height:1.3}
.t4ps li p{grid-column:2;color:var(--bk-ink-soft);line-height:1.8;text-wrap:pretty}
@supports (animation-timeline:view()){@media (prefers-reduced-motion:no-preference){
.t4ps-walked{stroke-dasharray:1;animation:t4ps-walk linear both;animation-timeline:view();animation-range:entry 70% cover 62%}
}}
@keyframes t4ps-walk{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@media (min-width:900px){.t4ps{display:grid;grid-template-columns:1.15fr 1fr;grid-template-areas:"p h" "p l";gap:1.5rem 5rem;padding:7rem 2.5rem;align-content:center}.t4ps h2{grid-area:h;align-self:end;font-size:${titleSize("6.5rem", "40vw")}}.t4ps-plan{grid-area:p;max-width:none;margin:0;align-self:center}.t4ps ol{grid-area:l}}
`;
