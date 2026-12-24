// «دفتر»: a bookshop in bookcloth. Lilac studio light, real cloth spines,
// cream pages, marigold and oxblood; one heavy literary face for names and
// prices, and nothing drawn that a photo can show.
import { DAFTAR_CARD_CSS } from "./card.styles";

/** The dark of an oxblood room at night: the bookcase's wall, the footer. */
export const ROOM = "color-mix(in srgb,var(--bk-primary) 58%,black)";

export const DAFTAR_CSS = `${DAFTAR_CARD_CSS}
.t4n-head{position:relative;z-index:50;background:var(--bk-accent);color:var(--bk-ink)}
.t4n-bar{display:flex;align-items:center;height:4rem;padding-inline:.6rem;padding-top:env(safe-area-inset-top,0px);box-sizing:content-box}
.t4n-mark{display:flex;align-items:center;min-height:2.75rem;padding-top:.3rem;margin-inline:.65rem auto;font-family:var(--bk-font-display);font-weight:900;font-size:1.75rem;line-height:1.3;color:var(--bk-primary);white-space:nowrap}
.t4n-mark img{height:2.5rem;width:auto;max-width:9rem;object-fit:contain}
.t4n-links{display:none}
.t4n-toggle,.t4n-cart{position:relative;display:grid;place-items:center;flex:none;width:2.75rem;height:2.75rem}
.t4n-cart b{position:absolute;top:0;inset-inline-end:0;min-width:1.3rem;height:1.3rem;display:grid;place-items:center;padding-inline:.25rem;border-radius:9rem;background:var(--bk-primary);color:var(--bk-on-primary);font-size:.8125rem;line-height:1;font-variant-numeric:tabular-nums;transition:transform .3s cubic-bezier(.2,.8,.2,1)}
.t4n-cart[data-bump] b{transform:scale(1.25)}
@media (min-width:900px){.t4n-bar{max-width:84rem;height:5rem;margin-inline:auto;padding-inline:2rem;gap:.35rem}.t4n-mark{font-size:2.2rem;margin-inline:.5rem 2.5rem}.t4n-links{display:flex;flex:1;gap:1.75rem;font-weight:600}.t4n-links a{display:inline-flex;align-items:center;min-height:2.75rem}.t4n-links a:hover{color:var(--bk-primary);text-decoration:underline;text-underline-offset:.4em}}
.t4n-menu{background:var(--bk-primary);color:var(--bk-on-primary)}
.t4n-menu .t4-menu-name{font-weight:900;font-size:1.75rem}
.t4n-menu .t4-menu-cats a{font-weight:900;font-size:clamp(2.2rem,10vw,3.25rem);min-height:4.25rem}
.t4n-menu .t4-menu-cats a:hover{color:var(--bk-secondary)}
.t4n-menu .t4-menu-foot{--bk-primary:var(--bk-secondary);--bk-on-primary:var(--bk-on-secondary)}
.t4n-menu .t4-menu-photo{width:3rem;height:3.75rem;border-radius:.3rem}

.t4n-grid{display:grid;grid-template-columns:1fr 1fr;gap:2rem .75rem;padding-bottom:4rem}
.t4n-heading{padding:4rem 0 1.5rem}
.t4n-heading :is(h1,h2){font-family:var(--bk-font-display);font-weight:900;font-size:clamp(3rem,14vw,6rem);line-height:1.15;color:var(--bk-primary);text-wrap:balance}
.t4n-heading p{margin-top:.4rem;font-size:1.0625rem;line-height:1.75;max-width:34rem}
@media (min-width:900px){.t4n-grid{grid-template-columns:repeat(4,1fr);gap:3.25rem 1.5rem;padding-bottom:7rem}.t4n-heading{padding:6.5rem 0 2.25rem}.t4n-card h3{font-size:1.125rem}.t4n-price{font-size:1.8rem}}

.t4n-foot{background:${ROOM};color:var(--bk-surface);padding:3.5rem 1.25rem calc(1.75rem + env(safe-area-inset-bottom,0px));text-align:center}
.t4n-foot-in{max-width:60rem;margin-inline:auto}
.t4n-foot h2{font-family:var(--bk-font-display);font-weight:900;font-size:clamp(3.2rem,15vw,8rem);line-height:1.25;color:var(--bk-secondary);text-wrap:balance}
.t4n-foot-say{font-size:1.125rem;line-height:1.75}
.t4n-foot-lines{display:flex;flex-wrap:wrap;justify-content:center;gap:0 1.75rem;margin-top:1.25rem;font-weight:700}
.t4n-foot-lines>*{display:inline-flex;align-items:center;min-height:2.75rem}
.t4n-foot-cols{display:grid;grid-template-columns:1fr 1fr;gap:1.5rem 1rem;margin-top:2rem}
.t4n-foot-cols>:nth-child(3):last-child{grid-column:1/-1}
.t4n-foot-cols h3{font-family:var(--bk-font-display);font-weight:800;font-size:1.25rem;line-height:1.6}
.t4n-foot-cols a{display:flex;align-items:center;justify-content:center;min-height:2.75rem;opacity:.86}
.t4n-foot a:hover{opacity:1;color:var(--bk-secondary)}
.t4n-foot-rights{margin-top:1.75rem;font-size:.875rem;opacity:.8}
@media (min-width:900px){.t4n-foot{padding-block:5.5rem 2.25rem}.t4n-foot-cols{grid-template-columns:repeat(3,1fr);margin-top:3rem}.t4n-foot-cols>:nth-child(3):last-child{grid-column:auto}}
@media (prefers-reduced-motion:reduce){.t4n-cart b{transition:none}}
`;
