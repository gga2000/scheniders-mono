// «سلة»: the market in full colour. Everything edible is photographed on
// its own colour in hard sunlight; around the photos there is only a pale
// ground, one heavy round face and large prices.
import { SELLA_CARD_CSS, sellaAcross } from "./card.styles";
import { LONE_CHILD } from "../shell/base.styles";
import { titleLines, titleSize } from "../shell/title-size";

// A list with one product has it lying across, or half a phone is empty.
const LONE = `.t4m-grid${LONE_CHILD}`;

export const SELLA_CSS = `${SELLA_CARD_CSS}
[data-store-root]{--t4-face:1.02}
[data-store-root] [data-latin]{--t4-face:1.12}
.t4m-head{position:relative;z-index:50;padding:calc(.6rem + env(safe-area-inset-top,0px)) .75rem 0;color:var(--bk-ink);pointer-events:none}
.t4m-bar{pointer-events:auto;display:flex;align-items:center;gap:.25rem;min-height:3.6rem;padding-inline:.45rem;border-radius:1.8rem;background:var(--bk-surface);box-shadow:0 .7rem 1.6rem -.9rem rgb(60 13 0/.5)}
.t4m-mark{--t4-bar:13rem;flex:1;min-width:0;display:flex;align-items:center;justify-content:center;min-height:2.75rem;font-family:var(--bk-font-display);font-weight:900;font-size:1.45rem;line-height:1.3;text-align:center}
.t4m-mark img{height:2.25rem;width:auto;max-width:9rem;object-fit:contain}
.t4m-icon{display:grid;place-items:center;flex:none;width:2.75rem;height:2.75rem;border-radius:50%}
.t4m-cart{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.4rem;flex:none;min-width:2.75rem;min-height:2.75rem;padding-inline:.8rem;border-radius:9rem;background:var(--bk-ink);color:var(--bk-surface);font-weight:800;transition:transform .25s cubic-bezier(.2,.8,.2,1)}
.t4m-cart[data-bump]{transform:scale(1.1)}
.t4m-links{display:none}
@media (min-width:900px){.t4m-head{padding:1rem 2rem 0}.t4m-bar{max-width:84rem;margin-inline:auto;min-height:4.25rem;padding-inline:.75rem;border-radius:2.2rem;gap:.5rem}.t4m-mark{--t4-bar:40rem;flex:none;font-size:1.75rem;text-align:inherit;margin-inline:.35rem 1.5rem}.t4m-links{display:flex;gap:1.75rem;flex:1;font-weight:600}.t4m-links a{display:inline-flex;align-items:center;min-height:2.75rem;white-space:nowrap}.t4m-links a:hover{color:var(--bk-primary-display)}.t4m-cart{min-height:3rem;padding-inline:1.1rem}}
.t4m-menu{background:var(--bk-accent);color:var(--bk-words-on-accent)}
.t4m-menu .t4-menu-name{font-weight:900;font-size:1.45rem}
.t4m-menu .t4-menu-cats a{font-weight:900;font-size:clamp(2.2rem,10vw,3.25rem);min-height:4rem}
.t4m-menu .t4-menu-photo{width:3.6rem;height:3.6rem;border-radius:1.1rem}

.t4m-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1.75rem .75rem;padding-bottom:3.5rem}
.t4m-heading{padding:3.5rem 0 1.5rem}
.t4m-heading :is(h1,h2){font-family:var(--bk-font-display);font-weight:900;font-size:${titleSize("clamp(2.9rem,13.5vw,5.5rem)", "89vw")};line-height:${titleLines(1.12)};text-wrap:balance}
.t4m-heading p{margin-top:.4rem;font-size:1.0625rem;line-height:1.7;max-width:34rem}
@media (min-width:900px){.t4m-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:2.75rem 1.5rem;padding-bottom:6rem}.t4m-heading{padding:5.5rem 0 2.25rem}.t4m-card h3{font-size:1.125rem}.t4m-grid .t4m-price{font-size:1.9rem}}
${LONE}{grid-template-columns:minmax(0,46rem)}${sellaAcross(LONE)}

.t4m-foot{position:relative;overflow:clip;border-radius:2.25rem 2.25rem 0 0;background:var(--bk-ink);color:var(--bk-surface);padding:3rem 1.25rem calc(1.5rem + env(safe-area-inset-bottom,0px))}
.t4m-foot-in{max-width:84rem;margin-inline:auto}
.t4m-foot h2{font-family:var(--bk-font-display);font-weight:900;--t4-foot:clamp(3.4rem,16.5vw,11rem);line-height:${titleLines(1.15)};color:var(--bk-accent-on-ink);text-wrap:balance}
.t4m-foot-say{font-size:1.1875rem;line-height:1.7;margin-top:.35rem}
.t4m-foot-pay{display:flex;flex-wrap:wrap;gap:.15rem 1.75rem;margin-top:1.35rem;font-weight:700;font-size:1.0625rem}
.t4m-foot-pay>*{display:inline-flex;align-items:center;min-height:2.75rem}
.t4m-foot-pay p:first-child{color:var(--bk-secondary-on-ink)}
.t4m-foot-cols{columns:2;column-gap:1.25rem;margin-top:1.5rem}
.t4m-foot-cols>*{break-inside:avoid;padding-bottom:1.35rem}
.t4m-foot-cols h3{font-weight:800;font-size:1.0625rem;min-height:2.25rem}
.t4m-foot-cols a{display:flex;align-items:center;min-height:2.75rem;opacity:.86}
.t4m-foot a:hover{color:var(--bk-secondary-on-ink);opacity:1}
.t4m-foot-rights{margin-top:.75rem;font-size:.875rem;opacity:.8}
@media (min-width:900px){.t4m-foot{border-radius:3rem 3rem 0 0;padding:5rem 2.5rem 2rem}.t4m-foot-cols{display:grid;grid-template-columns:repeat(3,minmax(0,16rem));gap:2rem;margin-top:2.75rem}}
@media (prefers-reduced-motion:reduce){.t4m-cart{transition:none}}
`;
