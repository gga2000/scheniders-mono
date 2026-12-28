import { DRIP, SCALLOP } from "./styles";
import { titleLines, titleSize } from "../shell/title-size";

export const DRIP_BAND_CSS = `
.t4db{position:relative;z-index:1;background:var(--bk-primary);color:var(--bk-surface-alt-on-primary)}
.t4db[data-tone=accent]{background:var(--bk-secondary);color:var(--bk-primary-on-secondary)}
.t4db[data-edge=drip]{z-index:2}
.t4db[data-edge=drip]::after{content:"";position:absolute;inset-inline:0;top:calc(100% - 1px);height:6rem;background:inherit;-webkit-mask:${DRIP} 0 0/21rem auto repeat-x;mask:${DRIP} 0 0/21rem auto repeat-x;pointer-events:none}
.t4db[data-edge=scallop]{margin-bottom:1.25rem}
.t4db[data-edge=scallop]::after{content:"";position:absolute;inset-inline:0;top:calc(100% - 1px);height:1.25rem;background:inherit;-webkit-mask:${SCALLOP} 50% 0/2.5rem 1.25rem repeat-x;mask:${SCALLOP} 50% 0/2.5rem 1.25rem repeat-x}
.t4db-in{display:flex;flex-direction:column}
.t4db-shot{position:relative;aspect-ratio:4/5}
.t4db-words{padding:1.25rem 1.25rem 3rem;margin-top:-1px;position:relative}
.t4db h2{font-family:var(--bk-font-display);font-weight:800;font-size:${titleSize("clamp(3.2rem,15.5vw,7rem)", "89vw")};line-height:${titleLines(1.05)};text-wrap:balance}
.t4db[data-tone=dark] h2{color:var(--bk-secondary-on-primary)}
.t4db p{margin-top:.9rem;font-size:1.125rem;line-height:1.8;max-width:30rem;text-wrap:pretty}
.t4db-cta{display:inline-flex;align-items:center;min-height:3.25rem;margin-top:1.4rem;padding-inline:1.75rem;border-radius:99px;background:var(--bk-secondary);color:var(--bk-primary-on-secondary);font-family:var(--bk-font-display);font-weight:800;font-size:1.15rem}
.t4db[data-tone=accent] .t4db-cta{background:var(--bk-primary);color:var(--bk-secondary-on-primary)}
@media (min-width:900px){.t4db-in{display:grid;grid-template-columns:1fr 1fr;align-items:center}.t4db[data-flip] .t4db-shot{order:1}.t4db-shot{aspect-ratio:auto;height:min(46rem,82svh)}.t4db-words{padding:3rem 6vw}.t4db h2{font-size:${titleSize("clamp(4rem,6.6vw,8rem)", "38vw")}}.t4db p{font-size:1.3rem}}
`;
