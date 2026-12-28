// «دفتر»: a bookshop as one big pop-up book. Everything lies on one strong
// blue; the worlds, the products and the gold moon are cut from coloured
// paper and photographed, and one heavy modern face carries the words.
import { DAFTAR_CARD_CSS, daftarAcross } from "./card.styles";
import { GLOW, INK, NIGHT, PAPER } from "./tones";
import { LONE_CHILD } from "../shell/base.styles";
import { titleLines, titleSize } from "../shell/title-size";

// The folded strip: every second page is hinged to the one before it, so
// the fold between two pairs comes toward the reader and the one inside a
// pair goes back. `--f` is how wide a page looks once it is turned by
// `--a`, seen from three page widths away; the margin takes the rest out.
const LOOSE = "[data-section-type=product_grid]:not(:has([data-catalog-grid]))";
const STRIP = `
${LOOSE} .t4n-grid{--pages:6;--w:min(66vw,22rem);--f:.8622;--a:18deg;display:flex;gap:0;margin-inline:calc(50% - 50vw);padding:.5rem 1.1rem 3.5rem;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none}
${LOOSE} .t4n-grid::-webkit-scrollbar{display:none}
${LOOSE} .t4n-grid>*{flex:none;width:var(--w)}
${LOOSE} .t4n-grid>:nth-child(even){margin-inline-start:calc(var(--w)*-2*(1 - var(--f)))}
${LOOSE} .t4n-card{height:100%;background:${PAPER};color:${INK};transform:perspective(calc(var(--w)*3)) rotateY(var(--turn));transform-origin:var(--hinge) 50%}
${LOOSE} .t4n-grid>:nth-child(odd){--turn:var(--a);--hinge:0%}
${LOOSE} .t4n-grid>:nth-child(even){--turn:calc(var(--a)*-1);--hinge:100%}
[data-store-root]:has([data-t4-rtl]) ${LOOSE} .t4n-grid>:nth-child(odd){--turn:calc(var(--a)*-1);--hinge:100%}
[data-store-root]:has([data-t4-rtl]) ${LOOSE} .t4n-grid>:nth-child(even){--turn:var(--a);--hinge:0%}
${LOOSE} .t4n-card::after{content:"";position:absolute;inset:0;pointer-events:none}
${LOOSE} .t4n-grid>:nth-child(even) .t4n-card::after{background:color-mix(in srgb,var(--bk-surface) 30%,black);opacity:.16}
${LOOSE} .t4n-shot{border-radius:0}
${LOOSE} .t4n-card h3{margin-top:1rem;padding-inline:1.15rem;font-weight:600;font-size:1.0625rem}
${LOOSE} .t4n-price{padding-inline:1.15rem;padding-bottom:1.15rem;font-size:1.75rem}
${LOOSE} .t4n-price s{flex-basis:100%}
${LOOSE} .t4n-act{--bk-primary:var(--t4n-gold);--bk-on-primary:var(--t4n-on-gold);top:auto;bottom:1.1rem;inset-inline-end:1rem}
@media (min-width:900px){${LOOSE} .t4n-grid{--w:min(24rem,calc(100vw/(var(--pages)*var(--f))));padding:1rem 0 6rem;justify-content:safe center}${LOOSE} .t4n-heading{margin-inline:calc(50% - 50vw + 2.75rem)}${LOOSE} .t4n-grid:has(>:nth-child(4):last-child){--pages:4}}
`;

// A list with one product has it lying across, or half a phone is empty.
const LONE = `[data-catalog-grid] .t4n-grid${LONE_CHILD}`;

export const DAFTAR_CSS = `${DAFTAR_CARD_CSS}
[data-store-root]{--t4-face:1}
.t4n-head{position:relative;z-index:50;background:var(--bk-surface);color:var(--bk-ink)}
.t4n-bar{position:relative;display:flex;align-items:center;height:4rem;padding-inline:.6rem;padding-top:env(safe-area-inset-top,0px);box-sizing:content-box}
.t4n-mark{--t4-bar:8.9rem;display:flex;align-items:center;min-height:2.75rem;margin-inline:.5rem auto;font-family:var(--bk-font-display);font-weight:900;font-size:1.5rem;line-height:1.4}
.t4n-bar:has([href$="/search"]) .t4n-mark{--t4-bar:11.7rem}
.t4n-mark img{height:2.5rem;width:auto;max-width:9rem;object-fit:contain}
.t4n-links{display:none}
.t4n-toggle{position:relative;display:grid;place-items:center;flex:none;width:2.75rem;height:2.75rem}
.t4n-ribbon{position:relative;align-self:flex-start;flex:none;display:flex;flex-direction:column;align-items:center;gap:.1rem;width:3.25rem;height:5rem;margin-inline-end:.35rem;padding-top:1.15rem;color:var(--bk-on-primary);filter:drop-shadow(0 .3rem .35rem rgb(0 0 0/.28));transition:height .5s cubic-bezier(.3,1.5,.5,1)}
.t4n-ribbon::before{content:"";position:absolute;z-index:-1;inset:0;background:var(--bk-primary);clip-path:polygon(0 0,100% 0,100% 100%,50% calc(100% - .85rem),0 100%)}
.t4n-ribbon[data-full]{height:6.4rem}
.t4n-ribbon[data-bump]{height:7.1rem}
.t4n-ribbon b{font-family:var(--bk-font-display);font-weight:900;font-size:1.25rem;line-height:1.3;font-variant-numeric:tabular-nums}
@media (min-width:900px){.t4n-bar{height:5rem;padding-inline:2.25rem;gap:.35rem}.t4n-bar .t4n-mark{--t4-bar:38rem;font-size:1.9rem;margin-inline:.5rem 2.5rem}.t4n-links{display:flex;flex:1;gap:1.9rem;font-weight:600}.t4n-links a{display:inline-flex;align-items:center;min-height:2.75rem;white-space:nowrap}.t4n-links a:hover{color:var(--bk-primary-text)}.t4n-ribbon{width:3.75rem;height:6.25rem;padding-top:1.6rem}.t4n-ribbon[data-full]{height:7.75rem}.t4n-ribbon[data-bump]{height:8.4rem}}
.t4n-menu{background:${NIGHT};color:var(--bk-light)}
.t4n-menu .t4-menu-name{font-weight:900;font-size:1.5rem}
.t4n-menu .t4-menu-cats a{font-weight:900;font-size:clamp(2.2rem,10.5vw,3.25rem);min-height:4.75rem;gap:1rem}
.t4n-menu .t4-menu-cats a:hover{color:${GLOW}}
.t4n-menu .t4-menu-photo{width:3.4rem;height:4.25rem;border-radius:.6rem}

.t4n-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1.9rem .8rem;padding-bottom:4rem}
.t4n-heading{padding:4.5rem 0 1.75rem}
.t4n-heading :is(h1,h2){font-family:var(--bk-font-display);font-weight:900;font-size:${titleSize("clamp(3.1rem,15.5vw,7rem)", "91vw")};line-height:${titleLines(1.2)};text-wrap:balance}
.t4n-heading p{margin-top:.4rem;font-size:1.0625rem;line-height:1.75;max-width:34rem}
@media (min-width:900px){.t4n-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:3rem 1.5rem;padding-bottom:7rem}.t4n-heading{padding:7rem 0 2.5rem}.t4n-card h3{font-size:1.125rem}.t4n-price{font-size:1.8rem}}
${LONE}{grid-template-columns:minmax(0,46rem)}${daftarAcross(LONE)}
${STRIP}
.t4n-foot{background:${NIGHT};color:var(--bk-light);padding:3.5rem 1.25rem calc(1.75rem + env(safe-area-inset-bottom,0px))}
.t4n-foot-in{max-width:80rem;margin-inline:auto}
.t4n-foot h2{font-family:var(--bk-font-display);font-weight:900;--t4-foot:clamp(3.4rem,17vw,11rem);line-height:${titleLines(1.2)};text-wrap:balance}
.t4n-foot-say{font-size:1.125rem;line-height:1.75}
.t4n-foot-lines{display:flex;flex-wrap:wrap;gap:0 1.75rem;margin-top:1.25rem;font-weight:700}
.t4n-foot-lines>*{display:inline-flex;align-items:center;min-height:2.75rem}
.t4n-foot-cols{display:grid;grid-template-columns:1fr 1fr;gap:1.5rem 1rem;margin-top:2rem}
.t4n-foot-cols>:nth-child(3):last-child{grid-column:1/-1}
.t4n-foot-cols h3{font-family:var(--bk-font-display);font-weight:900;font-size:1.25rem;line-height:1.6}
.t4n-foot-cols a{display:flex;align-items:center;min-height:2.75rem;opacity:.86}
.t4n-foot a:hover{opacity:1;color:${GLOW}}
.t4n-foot-rights{margin-top:1.75rem;font-size:.875rem;opacity:.8}
@media (min-width:900px){.t4n-foot{padding:5.5rem 2.25rem 2.25rem}.t4n-foot-cols{grid-template-columns:repeat(3,1fr);margin-top:3rem}.t4n-foot-cols>:nth-child(3):last-child{grid-column:auto}}
@media (prefers-reduced-motion:reduce){.t4n-ribbon{transition:none}}
`;
