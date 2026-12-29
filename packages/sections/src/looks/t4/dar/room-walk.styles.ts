import { titleLines, titleSize } from "../shell/title-size";

// A room's title has three lines of room between the header and the price
// tags at the bottom (`--taken` is the height they and the link use), so on a
// short screen it is set smaller instead of running behind the tags. A tall
// title face stands lower (`--down`), or a shadda on its first line would
// touch the shop's name in the header.
export const ROOM_WALK_CSS = `
.t4rw{position:relative;--taken:13.25rem;--down:calc(var(--bk-display-leading,0)*.25);--fit:calc((100svh - var(--taken))/(${titleLines(1.12)}*3 + var(--down)))}
.t4rw-stage{position:sticky;top:0;height:100svh;overflow:hidden;background:var(--bk-surface-alt)}
.t4rw-room{position:absolute;inset:0;background:var(--bk-surface-alt);color:var(--bk-ink)}
.t4rw-room[data-wall=light]{background:var(--bk-light);color:color-mix(in srgb,var(--bk-dark) 80%,black)}
.t4rw-room[data-wall=dark]{background:var(--bk-dark);color:var(--bk-light)}
.t4rw-room+.t4rw-room{clip-path:inset(calc((1 - var(--h))*74%) calc((1 - var(--w))*62%) calc((1 - var(--h))*26%) calc((1 - var(--w))*38%))}
.t4rw-room>picture,.t4rw-room>picture img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.t4rw-room>picture{transform:scale(calc(1 + var(--z,0)*.22));transform-origin:38% 70%;will-change:transform}
.t4rw-words{position:absolute;inset-inline:1.25rem;top:calc(4.75rem + env(safe-area-inset-top,0px));display:grid;justify-items:start;gap:.35rem}
.t4rw-words h1,.t4rw-words h2{font-family:var(--bk-font-display);font-weight:700;font-size:${titleSize("clamp(3rem,min(19.5vw,var(--fit)),9rem)", "89vw")};line-height:${titleLines(1.12)};margin-top:calc(var(--down)*1em);text-wrap:balance}
.t4rw-words a{display:inline-flex;align-items:center;gap:.5rem;min-height:2.75rem;font-size:1.0625rem;font-weight:500;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:.45em}
.t4rw-room[data-wall=light] .t4rw-words a{color:color-mix(in srgb,var(--bk-dark) 45%,black)}
.t4rw-foot{position:absolute;inset-inline:0;bottom:0;background:var(--bk-surface);color:var(--bk-ink);padding-bottom:env(safe-area-inset-bottom,0px)}
.t4rw-foot ul{display:grid;grid-template-columns:1fr 1fr}
.t4rw-foot li,.t4rw-foot a{display:grid;grid-row:span 2;grid-template-rows:subgrid;row-gap:.1rem}
.t4rw-foot li+li{border-inline-start:1px solid color-mix(in srgb,var(--bk-ink) 20%,transparent)}
.t4rw-foot a{min-height:5rem;padding:.55rem 1.25rem}
.t4rw-foot span:first-child{align-self:end;font-weight:600;line-height:1.35;text-wrap:balance;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}
.t4rw-foot [data-t4-price]{align-self:start;font-size:.95rem;color:var(--bk-ink-soft)}
.t4rw-foot small{font-size:.75em}
.t4rw-foot s{display:none}
.t4rw-plan{position:absolute;z-index:2;bottom:calc(6rem + env(safe-area-inset-bottom,0px));inset-inline-end:1rem;display:grid;width:6.5rem;height:5.75rem;border:1.5px solid currentColor;color:var(--bk-ink);background:color-mix(in srgb,var(--bk-surface) 82%,transparent)}
.t4rw-plan button{position:relative;min-width:0;border:0 solid currentColor}
.t4rw-plan button::after{content:"";position:absolute;inset:4px;background:var(--bk-primary-display);transform:scaleY(0);transform-origin:bottom;transition:transform .45s cubic-bezier(.2,.8,.2,1)}
.t4rw-plan button[aria-current]::after{transform:none}
.t4rw-plan[data-n="2"]{grid-template-columns:1fr 1fr}
.t4rw-plan[data-n="2"] button+button{border-inline-start-width:1.5px}
.t4rw-plan[data-n="3"]{grid-template:1fr 1fr/1.1fr 1fr}
.t4rw-plan[data-n="3"] button:first-child{grid-row:span 2}
.t4rw-plan[data-n="3"] button+button{border-inline-start-width:1.5px}
.t4rw-plan[data-n="3"] button:last-child{border-top-width:1.5px}
.t4rw-plan[data-n="4"]{grid-template:1fr 1fr/1fr 1fr}
.t4rw-plan[data-n="4"] button:nth-child(even){border-inline-start-width:1.5px}
.t4rw-plan[data-n="4"] button:nth-child(n+3){border-top-width:1.5px}
@media (min-width:900px){
.t4rw{--taken:17.5rem}
.t4rw-words{top:7.5rem;width:46%}
.t4rw-room[data-side=left] .t4rw-words{inset-inline:auto;left:2.5rem}
.t4rw-room[data-side=right] .t4rw-words{inset-inline:auto;right:2.5rem}
.t4rw-words h1,.t4rw-words h2{font-size:${titleSize("clamp(3.5rem,min(10vw,var(--fit)),11.5rem)", "46vw")}}
.t4rw-foot{min-width:min(38rem,50%)}
.t4rw-room[data-side=left] .t4rw-foot{inset-inline:auto;left:0}
.t4rw-room[data-side=right] .t4rw-foot{inset-inline:auto;right:0}
.t4rw-foot a{padding:1rem 2.5rem}
.t4rw-plan{bottom:2.5rem;width:8rem;height:7rem}
.t4rw[data-side=left] .t4rw-plan{inset-inline:auto;right:2.5rem}
.t4rw[data-side=right] .t4rw-plan{inset-inline:auto;left:2.5rem}
}
@media (prefers-reduced-motion:reduce){.t4rw-room>picture{transform:none}.t4rw-plan button::after{transition:none}}
[data-bk-motion=reduce] .t4rw-room>picture{transform:none}
`;
