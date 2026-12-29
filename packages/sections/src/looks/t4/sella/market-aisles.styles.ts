import { LONE_CHILD } from "../shell/base.styles";
import { titleLines, titleSize } from "../shell/title-size";
import { sellaAcross } from "./card.styles";
import { AFTER_OWN } from "./laps";

// Each room slides up over the one before it, or simply follows it where motion
// is off. On a phone a room's photo fades into the room's own colour at its
// foot, so the colour is one piece. On a computer one wide photo is the whole
// room: its goods on the far side, the name and the products on its empty wall.
// The wall gets a shade deeper where small light words lie on it. A room with
// no wide photo fades the tall one in from its lit side. A plain wall with only a
// product or two has them large beside its name, or most of a wide screen
// would be empty. On a phone a room's only product lies across.
const FEW = ".t4ai-plain .t4ai-goods:not(:has(.t4ai-row>:nth-child(3)))";
const LONE = `.t4ai-photo+.t4ai-goods .t4ai-row${LONE_CHILD}`;

export const AISLES_CSS = `
.t4ai-room{--lap:2.25rem;--tone:var(--bk-accent);--fg:var(--bk-words-on-accent);position:relative;display:flex;flex-direction:column;overflow:clip;border-radius:var(--lap) var(--lap) 0 0;margin-top:calc(var(--lap)*-1);background:var(--tone);color:var(--fg);padding-bottom:3.5rem}
main>div .t4ai-room:first-child{margin-top:0}
${AFTER_OWN} .t4ai-room:first-child{margin-top:calc(var(--lap)*-1)}
.t4ai-room[data-text=light]{--fg:color-mix(in srgb,var(--bk-light) 40%,white)}
.t4ai-room[data-text=dark]{--fg:var(--bk-dark)}
.t4ai-room:nth-of-type(2n+2).t4ai-plain:not([data-text]){--tone:var(--bk-secondary);--fg:var(--bk-words-on-secondary)}
.t4ai-photo{position:relative;flex:1;min-height:min(118vw,26rem);-webkit-mask:linear-gradient(#000 82%,transparent);mask:linear-gradient(#000 82%,transparent)}
.t4ai-photo img{object-position:50% 100%}
.t4ai-photo .t4ai-wide{display:none}
.t4ai-name{position:absolute;inset-inline:0;top:0;display:flex;flex-direction:column;align-items:flex-start;padding:5.75rem 1.25rem 0}
.t4ai-name h2{font-family:var(--bk-font-display);font-weight:900;font-size:${titleSize("clamp(3.1rem,14.5vw,5.5rem)", "89vw", 3)};line-height:${titleLines(1.12)};text-wrap:balance}
.t4ai-name span{display:inline-flex;align-items:center;gap:.35rem;min-height:2.75rem;font-weight:600;font-size:1.0625rem}
.t4ai-row{position:relative;display:flex;gap:.75rem;overflow-x:auto;scroll-snap-type:x proximity;scroll-padding-inline:1.25rem;padding-inline:1.25rem;scrollbar-width:none}
.t4ai-row::-webkit-scrollbar{display:none}
.t4ai-row>*{flex:0 0 41vw;max-width:12rem;height:auto;scroll-snap-align:start}
.t4ai-row .t4m-card h3 a{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.t4ai-plain .t4ai-name{position:static;padding-bottom:1.25rem}
.t4ai-plain .t4ai-row>*{flex-basis:62vw;max-width:17rem}
@media (max-width:899.98px){.t4ai-room[data-text=light]{background:linear-gradient(var(--tone) calc(100% - 17rem),color-mix(in srgb,var(--tone) 90%,black) calc(100% - 9rem))}${LONE}>*{flex:1 1 auto;max-width:none}${sellaAcross(LONE)}}
@media (min-height:38rem){.t4ai-room{min-height:100svh}.t4ai-plain{justify-content:center}}
@media (min-height:38rem) and (prefers-reduced-motion:no-preference){.t4ai-room{position:sticky;top:0}}
[data-bk-motion=reduce] .t4ai-room{position:relative}
@media (min-width:900px){
.t4ai-room{--lap:3rem;display:grid;grid-template-columns:1fr 1fr;align-items:center;padding:0;min-height:min(100svh,56rem)}
.t4ai-photo{position:absolute;inset-block:0;inset-inline-end:0;width:58%;-webkit-mask:linear-gradient(90deg,transparent 4%,#000 38%);mask:linear-gradient(90deg,transparent 4%,#000 38%)}
.t4ai[data-rtl] .t4ai-photo{transform:scaleX(-1)}
.t4ai-full .t4ai-photo{width:auto;inset-inline:0 -5vw;-webkit-mask:none;mask:none;transform:scaleX(-1)}
.t4ai[data-rtl] .t4ai-full .t4ai-photo{transform:none}
.t4ai-full .t4ai-tall{display:none}.t4ai-full .t4ai-wide{display:block;object-position:100% 100%}
.t4ai-full{grid-template-columns:.9fr 1.1fr}
.t4ai-full[data-text=light] .t4ai-photo::after{content:"";position:absolute;inset:0;background:radial-gradient(60% 45% at 78% 100%,rgb(0 0 0/.21),transparent)}
.t4ai-goods{--edge:max(2.5rem,calc((100vw - 84rem)/2));position:relative;min-width:0;padding:6.5rem 0 3rem;padding-inline-start:var(--edge)}
.t4ai-name{position:static;padding:0}
.t4ai-name h2{font-size:${titleSize("clamp(4rem,7vw,8rem)", "42vw", 3)};line-height:${titleLines(1.1)}}
.t4ai-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1.25rem;margin-top:1.75rem;padding:0;overflow:visible}
.t4ai-row>*{max-width:none}
.t4ai-row>:nth-child(n+4){display:none}
.t4ai-row .t4m-price{font-size:clamp(1.5rem,1.9vw,2rem)}
.t4ai-plain{grid-template-columns:1fr}.t4ai-plain .t4ai-goods{padding-inline-end:var(--edge)}
.t4ai-plain .t4ai-row{grid-template-columns:repeat(4,minmax(0,1fr))}.t4ai-plain .t4ai-row>*{max-width:none}.t4ai-plain .t4ai-row>:nth-child(4){display:flex}
${FEW}{display:grid;grid-template-columns:1fr 1.15fr;align-items:center;gap:3rem}
${FEW} .t4ai-row{display:flex;justify-content:center;margin-top:0}
${FEW} .t4ai-row>*{flex:0 1 min(25rem,54svh)}
}
`;
