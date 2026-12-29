import { titleLines, titleSize } from "../shell/title-size";

// On an upright screen the tray stands under the words, however many they
// are, wider than the screen and with the button in its middle still on it.
// On a wide one, and on a phone held sideways, it stands beside them: the
// words start under the longest drip of the header, and the title takes its
// size from the window's height too, so neither runs into the chocolate.
// In a window nearly as tall as it is wide the tray would grow over them, so
// there it lies whole on its side, in a section no taller than it needs.
export const TRAY_HERO_CSS = `
.t4th{--tray:clamp(34rem,154vw,60rem);--bar:3.75rem;position:relative;overflow:hidden;background:var(--bk-surface);color:var(--bk-ink);display:grid;grid-template-rows:auto 1fr;min-height:max(44rem,calc(100svh - var(--bar)));text-align:center}
.t4th-words{position:relative;min-height:21.75rem;padding:4.4rem 1rem 2rem}
.t4th h1{font-family:var(--bk-font-display);font-weight:800;font-size:${titleSize("clamp(3.9rem,19vw,8rem)", "92vw", 3)};line-height:${titleLines(0.98)};margin-bottom:max(1rem,.325em);text-wrap:balance}
.t4th-words p{font-size:1.125rem;font-weight:600;line-height:1.6;text-wrap:balance}
.t4th-plate{position:relative;min-height:calc(var(--tray)/2 + 5.5rem);pointer-events:none}
.t4th-tray{position:absolute;top:0;left:50%;width:var(--tray);aspect-ratio:1;translate:-50% 0}
.t4th-spin{position:absolute;inset:0;filter:drop-shadow(0 1.5rem 1.6rem color-mix(in srgb,var(--bk-dark) 45%,transparent))}
.t4th-cta{position:absolute;z-index:1;top:calc(var(--tray)/2);left:50%;translate:-50% -50%;display:grid;place-items:center;width:8.75rem;height:8.75rem;border-radius:50%;background:var(--bk-primary);color:var(--bk-secondary-on-primary);font-family:var(--bk-font-display);font-weight:800;font-size:min(1.5rem,max(1rem,6.5rem*2.4/var(--len,1)));line-height:${titleLines(1.15)};padding:1rem;text-align:center;text-wrap:balance;transition:scale .35s cubic-bezier(.2,.8,.2,1);pointer-events:auto}
.t4th-cta:hover{scale:1.06}.t4th-cta:active{scale:.96}
@supports (animation-timeline:scroll()){@media (prefers-reduced-motion:no-preference){.t4th-spin{animation:t4th-spin linear both;animation-timeline:scroll(root);animation-range:0 120vh}}}
[data-bk-motion=reduce] .t4th-spin{animation:none}
@keyframes t4th-spin{to{rotate:-100deg}}
@media (min-width:900px),(orientation:landscape) and (min-width:600px){
.t4th{--tray:max(62vw,min(112svh,68vw));min-height:calc(100svh - var(--bar));text-align:var(--t4-side,start);grid-template-rows:none;align-items:center}
.t4th-words{min-height:0;padding:5.75rem 5vw 1.25rem;width:48%}
.t4th h1{font-size:${titleSize("clamp(3.4rem,min(9.4vw,34svh - 5.5rem),11rem)", "38vw")}}
.t4th-words p{font-size:clamp(1.125rem,1.6vw,1.4rem);max-width:28rem}
.t4th-plate{position:absolute;inset:0;min-height:0}
.t4th-tray{top:50%;left:23%;translate:-50% -50%}
.t4th-cta{top:50%;left:23%;width:12rem;height:12rem;font-size:min(2.1rem,max(1.25rem,9.5rem*2.4/var(--len,1)))}
.t4th-ltr .t4th-tray,.t4th-ltr .t4th-cta{left:77%}
}
@media (min-width:900px){.t4th{--bar:4.75rem}}
@media (min-width:900px) and (max-aspect-ratio:13/10){.t4th{--room:min(100svh - var(--bar),78vw);--tray:min(66vw,var(--room) - 8rem);min-height:var(--room)}}
`;
