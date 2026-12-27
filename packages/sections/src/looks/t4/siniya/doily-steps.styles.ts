import { titleSize } from "../shell/title-size";

// The shape of a card with scallops all round, whatever its height: a field
// of dots that ends at its edges, and a plain middle over the gaps in it.
const CARD = "radial-gradient(closest-side,#000 97%,transparent) 0 0/var(--bump) var(--bump) round,linear-gradient(#000 0 0) 50%/calc(100% - var(--bump)*.96) calc(100% - var(--bump)*.96) no-repeat";
const SHADOW = "filter:drop-shadow(0 .8rem .9rem color-mix(in srgb,var(--bk-dark) 26%,transparent))";
const FOUR = ":has(>:nth-child(4))";

// On a computer the words of a round paper are sized by the paper, which
// grows and shrinks with the screen. Four papers lie in two rows until they
// have room beside each other.
export const DOILY_STEPS_CSS = `
.t4ds{background:var(--bk-surface);color:var(--bk-ink);padding:4rem 1rem 3rem;overflow:hidden}
.t4ds h2{font-family:var(--bk-font-display);font-weight:800;font-size:${titleSize("clamp(3rem,14vw,6.5rem)", "91vw")};line-height:1.08;text-align:center;text-wrap:balance}
.t4ds ol{display:grid;max-width:26rem;margin:2rem auto 0}
.t4ds li{position:relative;width:17.25rem;aspect-ratio:1;display:grid;place-content:center;justify-items:center;text-align:center;color:var(--bk-surface-alt)}
.t4ds li+li{margin-top:-2.75rem}
.t4ds li:nth-child(odd){justify-self:start;z-index:1}
.t4ds li:nth-child(even){justify-self:end;color:var(--bk-secondary);z-index:2}
.t4ds li:nth-child(3n){color:var(--bk-primary)}
.t4ds svg{position:absolute;inset:0;width:100%;height:100%;${SHADOW}}
.t4ds li>*{position:relative}
.t4ds li>svg{position:absolute}
.t4ds li>:not(svg){color:var(--bk-primary-text)}
.t4ds li:nth-child(even)>:not(svg){color:var(--bk-primary-on-secondary)}
.t4ds li:nth-child(3n)>:not(svg){color:var(--bk-surface-alt-on-primary)}
.t4ds li>b{font-family:var(--bk-font-display);font-weight:800;font-size:3.6rem;line-height:1}
.t4ds li:nth-child(3n)>b{color:var(--bk-secondary-on-primary)}
.t4ds h3{font-family:var(--bk-font-display);font-weight:800;font-size:1.5rem;line-height:1.3;max-width:12rem;text-wrap:balance}
.t4ds p{margin-top:.2rem;font-size:.9688rem;font-weight:500;line-height:1.6;max-width:11.5rem;text-wrap:balance}
.t4ds [data-cards]{--bump:2rem;max-width:27rem}
.t4ds [data-cards] li{width:auto;justify-self:stretch;aspect-ratio:auto;padding:2.2rem 2rem 2.6rem;${SHADOW}}
.t4ds [data-cards] li::before{content:"";position:absolute;inset:0;background:currentColor;-webkit-mask:${CARD};mask:${CARD}}
.t4ds [data-cards] :is(h3,p){max-width:none}
@media (max-width:899.98px){
.t4ds [data-cards] li+li{margin-top:-1rem}
.t4ds [data-cards] li:nth-child(odd){margin-inline-end:1.25rem}
.t4ds [data-cards] li:nth-child(even){margin-inline-start:1.25rem}
}
@supports (animation-timeline:view()){@media (prefers-reduced-motion:no-preference){.t4ds svg{animation:t4ds-turn linear both;animation-timeline:view()}}}
[data-bk-motion=reduce] .t4ds svg{animation:none}
@keyframes t4ds-turn{from{rotate:-26deg}to{rotate:26deg}}
@media (min-width:900px){
.t4ds{padding:6.5rem 2.5rem 5rem}
.t4ds ol{display:flex;justify-content:center;max-width:78rem;margin-top:3rem}
.t4ds li{width:25rem;flex:0 1 25rem;container-type:inline-size}
.t4ds li+li{margin-top:0;margin-inline-start:-2.25rem}
.t4ds li:nth-child(even){translate:0 3rem}
.t4ds li>b{font-size:min(5rem,20cqw)}
.t4ds h3{font-size:min(2rem,8cqw);max-width:64cqw}
.t4ds p{font-size:min(1.125rem,4.5cqw);max-width:60cqw}
.t4ds [data-cards]{--bump:2.75rem;display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);align-items:start;max-width:78rem}
.t4ds [data-cards] li{margin:0 -.6rem;padding:3rem 2.5rem 3.4rem}
.t4ds [data-cards] h3{font-size:clamp(1.5rem,7.4cqw,2rem)}
.t4ds [data-cards] p{font-size:clamp(1rem,4.5cqw,1.125rem)}
}
@media (min-width:900px) and (max-width:1199.98px){
.t4ds ol${FOUR}{flex-wrap:wrap;row-gap:1rem;max-width:48rem}
.t4ds ol:not([data-cards])${FOUR}>:nth-child(3){margin-inline-start:0}
.t4ds [data-cards]${FOUR}{grid-auto-flow:row;grid-template-columns:repeat(2,minmax(0,1fr));max-width:56rem}
}
`;
