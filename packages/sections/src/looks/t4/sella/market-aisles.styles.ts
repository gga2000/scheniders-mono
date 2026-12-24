// A room's photo fades into the room's own colour at its foot (on a
// computer, at its inner side, which is its lit side either way it faces),
// so the colour is one piece.
export const AISLES_CSS = `
.t4ai-room{--tone:var(--bk-accent);--fg:var(--bk-ink);position:relative;display:flex;flex-direction:column;overflow:clip;border-radius:2.25rem 2.25rem 0 0;margin-top:-2.25rem;background:var(--tone);color:var(--fg);padding-bottom:3.5rem}
.t4ai-room[data-text=light]{--fg:var(--bk-surface)}
.t4ai-room:nth-of-type(2n+2).t4ai-plain{--tone:var(--bk-secondary)}
.t4ai-photo{position:relative;flex:1;min-height:min(118vw,26rem);-webkit-mask:linear-gradient(#000 82%,transparent);mask:linear-gradient(#000 82%,transparent)}
.t4ai-photo img{object-position:50% 100%}
.t4ai-name{position:absolute;inset-inline:0;top:0;display:flex;flex-direction:column;align-items:flex-start;padding:5.75rem 1.25rem 0}
.t4ai-name h2{font-family:var(--bk-font-display);font-weight:900;font-size:clamp(3.1rem,14.5vw,5.5rem);line-height:1.12;text-wrap:balance}
.t4ai-name span{display:inline-flex;align-items:center;gap:.35rem;min-height:2.75rem;font-weight:600;font-size:1.0625rem}
.t4ai-row{position:relative;display:flex;gap:.75rem;overflow-x:auto;scroll-snap-type:x proximity;scroll-padding-inline:1.25rem;padding-inline:1.25rem;scrollbar-width:none}
.t4ai-row::-webkit-scrollbar{display:none}
.t4ai-row>*{flex:0 0 41vw;max-width:12rem;height:auto;scroll-snap-align:start}
.t4ai-plain .t4ai-name{position:static;padding-bottom:1.25rem}
.t4ai-plain .t4ai-row>*{flex-basis:62vw;max-width:17rem}
@media (min-height:38rem){.t4ai-room{position:sticky;top:0;min-height:100svh}.t4ai-plain{justify-content:center}}
@media (min-width:900px){
.t4ai-room{display:grid;grid-template-columns:1fr 1fr;align-items:center;padding:0;min-height:min(100svh,56rem);border-radius:3rem 3rem 0 0;margin-top:-3rem}
.t4ai-photo{position:absolute;inset-block:0;inset-inline-end:0;width:58%;-webkit-mask:linear-gradient(90deg,transparent 4%,#000 38%);mask:linear-gradient(90deg,transparent 4%,#000 38%)}
.t4ai[data-rtl] .t4ai-photo{transform:scaleX(-1)}
.t4ai-goods{--edge:max(2.5rem,calc((100vw - 84rem)/2));position:relative;min-width:0;padding:6.5rem 0 3rem;padding-inline-start:var(--edge)}
.t4ai-name{position:static;padding:0}
.t4ai-name h2{font-size:clamp(4rem,6.6vw,7.5rem)}
.t4ai-row{display:grid;grid-template-columns:repeat(4,1fr);gap:1.1rem;margin-top:1.75rem;padding:0;overflow:visible}
.t4ai-row>*{max-width:none}
.t4ai-row>:nth-child(n+5){display:none}
.t4ai-row h3{font-size:.9375rem}
.t4ai-row .t4m-price{font-size:clamp(1.3rem,1.75vw,1.7rem)}
.t4ai-plain{grid-template-columns:1fr}.t4ai-plain .t4ai-goods{padding-inline-end:var(--edge)}
}
`;
