import { daftarAcross } from "./card.styles";

// One big book, open in front of the shopper. On a phone its spine lies
// across the screen: a world stands on the upper page and its products lie
// on the lower one, and the lower page is lifted over the upper. On a
// computer the spine stands up and pages turn from side to side, the way
// the page is read (`--way`). A leaf has two faces: the products of one
// world and, on its back, the next world. `--t` is how far it has turned.
// On a phone a page's only product lies across it.
const LONE = ".t4wp-row[data-count='1']";

export const WORLD_PAGES_CSS = `
.t4wp{--head:4rem;--way:-1;position:relative;height:calc(100svh - var(--head) + (var(--n) - 1)*92svh)}
.t4wp[data-rtl]{--way:1}
.t4wp-stage{position:sticky;top:var(--head);height:calc(100svh - var(--head));overflow:hidden;perspective:240vw;perspective-origin:50% 50%;background:color-mix(in srgb,var(--bk-surface) 60%,black)}
.t4wp-half,.t4wp-leaf{position:absolute;inset-inline:0;height:50%}
.t4wp-half{overflow:hidden;isolation:isolate}
.t4wp-half:first-child{top:0}
.t4wp-leaf,.t4wp-half:last-child:not(:first-child){top:50%}
.t4wp-leaf{transform-style:preserve-3d;transform-origin:50% 0;transform:rotateX(calc(var(--t,0)*180deg));will-change:transform}
.t4wp-face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;overflow:hidden}
.t4wp-face+.t4wp-face{transform:rotateX(180deg)}
.t4wp-face::after{content:"";position:absolute;z-index:4;inset:0;background:black;opacity:calc(var(--t,0)*.7);pointer-events:none}
.t4wp-face+.t4wp-face::after{opacity:calc((1 - var(--t,0))*.7)}
.t4wp-page{position:absolute;inset:0;background:var(--tone,var(--bk-surface-alt));color:color-mix(in srgb,var(--t4n-blue) 26%,black)}
.t4wp-page[data-text=light]{color:white}
.t4wp-page::after{content:"";position:absolute;z-index:3;pointer-events:none;inset-inline:0;height:2.75rem}
.t4wp-world::after{bottom:0;background:linear-gradient(transparent,color-mix(in srgb,black 34%,transparent))}
.t4wp-goods::after{top:0;background:linear-gradient(color-mix(in srgb,black 30%,transparent),transparent)}
.t4wp-world img{object-fit:cover;object-position:50% 100%}
.t4wp-world h2{position:relative;z-index:2;padding:clamp(.8rem,2.6svh,1.75rem) 1.1rem 0;font-family:var(--bk-font-display);font-weight:900;font-size:min(17vw,var(--tall,9.6svh),91vw/(var(--ems)*1.07),6.5rem);line-height:1.2;text-wrap:balance}
.t4wp-world h2[data-lines="2"]{--tall:7.4svh;line-height:1.15}
.t4wp-goods{display:flex;flex-direction:column;padding:1.35rem 1.1rem calc(.9rem + env(safe-area-inset-bottom,0px))}
.t4wp-row{flex:1;min-height:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.8rem}
.t4wp-row>:nth-child(n+3){display:none}
.t4wp-row>*{min-height:0}
.t4wp-row .t4n-shot{flex:1;min-height:0;aspect-ratio:auto}
.t4wp-row .t4n-card h3{margin-top:.45rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.t4wp-row .t4n-price{font-size:min(1.45rem,14cqw);line-height:1.25}
.t4wp-all{display:flex;align-items:center;justify-content:center;gap:.5rem;min-height:3rem;margin-top:.7rem;border-radius:9rem;background:color-mix(in srgb,var(--t4n-blue) 26%,black);color:white;font-weight:700}
.t4wp-page[data-text=light] .t4wp-all{background:white;color:color-mix(in srgb,var(--bk-surface) 60%,black)}
@media (max-width:899.98px) and (orientation:portrait){${LONE}{grid-template-columns:minmax(0,1fr)}${daftarAcross(LONE)}}
@media (min-width:900px){.t4wp{--head:5rem}}
@media (min-width:900px),(orientation:landscape){
.t4wp{height:calc(100svh - var(--head) + (var(--n) - 1)*105svh)}
.t4wp-stage{perspective:200vw}
.t4wp-half,.t4wp-leaf{height:auto;top:0!important;bottom:0;inset-inline:auto;width:50%}
.t4wp-half:first-child{inset-inline-start:0}
.t4wp-leaf,.t4wp-half:last-child:not(:first-child){inset-inline-start:50%}
.t4wp-leaf{transform-origin:0 50%;transform:rotateY(calc(var(--t,0)*180deg*var(--way)))}
.t4wp[data-rtl] .t4wp-leaf{transform-origin:100% 50%}
.t4wp-face+.t4wp-face{transform:rotateY(180deg)}
.t4wp-page::after{height:auto;inset-block:0;inset-inline:auto;width:5rem}
.t4wp-world::after{inset-inline-end:0;background:linear-gradient(to right,transparent,color-mix(in srgb,black 30%,transparent))}
.t4wp-goods::after{inset-inline-start:0;background:linear-gradient(to left,transparent,color-mix(in srgb,black 26%,transparent))}
.t4wp[data-rtl] .t4wp-world::after{background:linear-gradient(to left,transparent,color-mix(in srgb,black 30%,transparent))}
.t4wp[data-rtl] .t4wp-goods::after{background:linear-gradient(to right,transparent,color-mix(in srgb,black 26%,transparent))}
.t4wp-world h2{padding:clamp(2rem,6.5svh,4.5rem) clamp(2rem,4vw,5rem) 0;font-size:min(8.4vw,var(--tall,15svh),42vw/(var(--ems)*1.07),10rem)}
.t4wp-world h2[data-lines="2"]{--tall:11svh}
.t4wp-goods{padding:clamp(1.5rem,4svh,3rem) clamp(2.5rem,5vw,6rem) clamp(1.25rem,3svh,2.25rem)}
.t4wp-row{grid-auto-rows:minmax(0,1fr);gap:clamp(1rem,2.4svh,1.75rem) 1.75rem}
.t4wp-row>:nth-child(n+3){display:flex}
.t4wp-row[data-count="1"]{grid-template-columns:minmax(0,28rem);justify-content:center}
.t4wp-row[data-count="3"]>:first-child{grid-row:span 2}
.t4wp-row .t4n-card h3{font-size:1.125rem}
.t4wp-row .t4n-price{font-size:1.75rem}
.t4wp-all{align-self:center;min-width:16rem;min-height:3.25rem;margin-top:1.5rem;padding-inline:2rem}
}
@media (max-height:520px) and (orientation:landscape){
.t4wp-world h2{padding-top:.5rem}
.t4wp-goods{padding:.75rem 1.25rem}
.t4wp-row{gap:1rem}
.t4wp-row>:nth-child(n+3){display:none}
.t4wp-row[data-count="3"]>:first-child{grid-row:auto}
.t4wp-row .t4n-card h3{margin-top:.25rem;font-size:1rem}
.t4wp-row .t4n-price{font-size:1.25rem}
.t4wp-all{min-height:2.75rem;margin-top:.4rem}
}
`;
