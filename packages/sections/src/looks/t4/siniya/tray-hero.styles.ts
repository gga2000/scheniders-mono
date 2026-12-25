// On a wide screen the words start under the longest drip of the header, and
// the title takes its size from the window's height too, so on a small laptop
// neither runs into the chocolate.
export const TRAY_HERO_CSS = `
.t4th{position:relative;overflow:hidden;background:var(--bk-surface);color:var(--bk-ink);min-height:max(44rem,calc(100svh - 3.75rem));text-align:center}
.t4th-words{position:relative;padding:4.4rem 1rem 0}
.t4th h1{font-family:var(--bk-font-display);font-weight:800;font-size:clamp(3.9rem,19vw,8rem);line-height:.98;text-wrap:balance}
.t4th-words p{margin-top:1.5rem;font-size:1.125rem;font-weight:600;line-height:1.6;text-wrap:balance}
.t4th-tray{position:absolute;top:21.75rem;left:50%;width:max(154vw,34rem);aspect-ratio:1;translate:-50% 0}
.t4th-spin{position:absolute;inset:0;filter:drop-shadow(0 1.5rem 1.6rem color-mix(in srgb,var(--bk-ink) 45%,transparent))}
.t4th-cta{position:absolute;z-index:1;top:calc(21.75rem + max(77vw,17rem));left:50%;translate:-50% -50%;display:grid;place-items:center;width:8.75rem;height:8.75rem;border-radius:50%;background:var(--bk-primary);color:var(--bk-secondary);font-family:var(--bk-font-display);font-weight:800;font-size:1.5rem;line-height:1.15;padding:1rem;text-wrap:balance;transition:scale .35s cubic-bezier(.2,.8,.2,1)}
.t4th-cta:hover{scale:1.06}.t4th-cta:active{scale:.96}
@supports (animation-timeline:scroll()){@media (prefers-reduced-motion:no-preference){.t4th-spin{animation:t4th-spin linear both;animation-timeline:scroll(root);animation-range:0 120vh}}}
[data-bk-motion=reduce] .t4th-spin{animation:none}
@keyframes t4th-spin{to{rotate:-100deg}}
@media (min-width:900px){
.t4th{min-height:calc(100svh - 4.75rem);text-align:var(--t4-side,start);display:grid;align-items:center}
.t4th-words{padding:5.75rem 5vw 1.25rem;width:48%}
.t4th h1{font-size:clamp(4.5rem,min(9.4vw,34svh - 5.5rem),11rem)}
.t4th-words p{font-size:1.4rem;max-width:28rem}
.t4th-tray{top:50%;left:23%;width:max(62vw,112svh);translate:-50% -50%}
.t4th-cta{top:50%;left:23%;width:12rem;height:12rem;font-size:2.1rem}
.t4th-ltr .t4th-tray,.t4th-ltr .t4th-cta{left:77%}
}
`;
