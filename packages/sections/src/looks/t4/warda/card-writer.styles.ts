import { SATIN } from "./styles";
import { awayFrom, KNOWS_FROM } from "../shell/away-from";
import { titleSize } from "../shell/title-size";

export const CARD_WRITER_CSS = `
.t4cw{background:var(--bk-accent);color:var(--bk-words-on-accent);padding:3.75rem 0 3.25rem;margin-top:1.5rem;overflow:hidden}
.t4cw h2{padding-inline:1.25rem;font-family:var(--bk-font-display);font-weight:700;font-size:${titleSize("clamp(2.9rem,13.5vw,6.5rem)", "89vw")};line-height:1.3;text-align:center;text-wrap:balance}
.t4cw-days{display:flex;justify-content:safe center;gap:1.4rem;overflow-x:auto;padding-inline:1.25rem;scrollbar-width:none}
.t4cw-days::-webkit-scrollbar{display:none}
.t4cw-days button{position:relative;flex:none;min-height:3rem;font-weight:600;font-size:1.0625rem}
.t4cw-days button::after{content:"";position:absolute;inset-inline:0;bottom:.45rem;height:2px;background:currentColor;transform:scaleX(0);transition:transform .4s cubic-bezier(.2,.8,.2,1)}
.t4cw-days button[aria-pressed=true]::after{transform:none}
.t4cw-card{position:relative;display:grid;place-items:center;width:min(calc(100% - 2.5rem),36rem);aspect-ratio:7/5;margin:1.5rem auto 0;padding:1.75rem 1.75rem 1.75rem 3.9rem;background:var(--bk-surface-alt);color:var(--bk-primary-text);rotate:-2deg;box-shadow:0 2.2rem 2.4rem -1.6rem color-mix(in srgb,var(--bk-dark) 70%,transparent),0 .15rem .5rem color-mix(in srgb,var(--bk-dark) 18%,transparent)}
${KNOWS_FROM}{.t4cw-card{background:radial-gradient(120% 120% at 20% 0,color-mix(in srgb,var(--bk-surface-alt) 40%,${awayFrom("var(--bk-primary-text)")}),var(--bk-surface-alt))}}
.t4cw-card::before{content:"";position:absolute;inset:.7rem .7rem .7rem 2.9rem;border:1px solid color-mix(in srgb,currentColor 38%,transparent);pointer-events:none}
.t4cw-ribbon{position:absolute;inset-block:-.35rem;left:.75rem;width:1.5rem;background:${SATIN.replace("linear-gradient(", "linear-gradient(90deg,")};box-shadow:.15rem 0 .4rem -.1rem color-mix(in srgb,var(--bk-dark) 50%,transparent)}
.t4cw-words{display:grid;width:100%;font-family:var(--bk-font-display);font-weight:600;line-height:1.75;text-align:center;font-size:clamp(1.55rem,7.4vw,2.9rem)}
.t4cw-card[data-size=m] .t4cw-words{font-size:clamp(1.25rem,5.7vw,2.2rem)}
.t4cw-card[data-size=s] .t4cw-words{font-size:clamp(1rem,4.3vw,1.7rem)}
.t4cw-words>*{grid-area:1/1;width:100%;font:inherit;text-align:center;overflow-wrap:anywhere}
.t4cw-words>span{visibility:hidden;white-space:pre-wrap}
.t4cw-words textarea{height:100%;resize:none;overflow:hidden;background:none;border:0;outline:0;padding:0;color:inherit;caret-color:currentColor}
.t4cw-words textarea::placeholder{color:currentColor;opacity:.62}
.t4cw-card:focus-within::before{border-color:currentColor;border-width:2px}
.t4cw-words[data-written]{--m:linear-gradient(90deg,transparent 0 46%,#000 54%) 0 0/220% 100% no-repeat;-webkit-mask:var(--m);mask:var(--m);-webkit-mask-position:100% 0;mask-position:100% 0;animation:t4cw-ink 1.1s cubic-bezier(.4,.1,.4,1)}
.t4cw:not([class*="rtl"]) .t4cw-words[data-written]{--m:linear-gradient(90deg,#000 0 46%,transparent 54%) 0 0/220% 100% no-repeat;-webkit-mask-position:0 0;mask-position:0 0;animation-name:t4cw-ink-ltr}
@keyframes t4cw-ink{from{-webkit-mask-position:0 0;mask-position:0 0}}
@keyframes t4cw-ink-ltr{from{-webkit-mask-position:100% 0;mask-position:100% 0}}
.t4cw-lines{display:flex;flex-wrap:wrap;justify-content:center;gap:0 1.5rem;max-width:44rem;margin:1.75rem auto 0;padding-inline:1.25rem}
.t4cw-lines button{min-height:2.9rem;font-size:1.0625rem;font-weight:500;line-height:1.6;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:.45em;text-decoration-color:color-mix(in srgb,currentColor 45%,transparent)}
.t4cw-lines button[aria-pressed=true]{text-decoration-color:currentColor;text-decoration-thickness:2px;font-weight:700}
.t4cw-gifts{margin-top:2.5rem}
.t4cw-gifts h3{padding-inline:1.25rem;font-family:var(--bk-font-display);font-weight:700;font-size:1.75rem;line-height:1.6;text-align:center}
.t4cw-gifts ul{display:flex;gap:.75rem;overflow-x:auto;margin-top:.75rem;padding-inline:1.25rem;scroll-padding-inline:1.25rem;scroll-snap-type:x proximity;scrollbar-width:none}
.t4cw-gifts ul::-webkit-scrollbar{display:none}
.t4cw-gifts li{flex:0 0 8.25rem;scroll-snap-align:start}
.t4cw-gifts li>*{display:grid;gap:.15rem;width:100%;text-align:var(--t4-side,start)}
.t4cw-shot{position:relative;aspect-ratio:3/4;overflow:hidden;margin-bottom:.5rem;background:var(--bk-surface-alt)}
.t4cw-shot img{transition:transform 1s cubic-bezier(.2,.7,.2,1)}
.t4cw-gifts li>:hover img{transform:scale(1.05)}
.t4cw-shot+b{font-weight:600;line-height:1.5}
.t4cw-gifts [data-t4-price]{font-weight:700;font-size:.95rem}
.t4cw-gifts small{font-size:.75em;font-weight:500}
.t4cw-gifts s{margin-inline-start:.4rem;font-size:.85em;font-weight:500}
@media (min-width:900px){.t4cw{padding:7rem 0 6rem;margin-top:3rem}.t4cw-days{gap:2.5rem}.t4cw-days button{font-size:1.25rem}.t4cw-card{margin-top:2.5rem;padding:3rem 3rem 3rem 5.5rem}.t4cw-ribbon{left:1.25rem;width:2.2rem}.t4cw-card::before{inset:1.1rem 1.1rem 1.1rem 4.4rem}.t4cw-lines{margin-top:2.5rem}.t4cw-lines button{font-size:1.2rem}.t4cw-gifts ul{justify-content:safe center;gap:1.25rem}.t4cw-gifts li{flex-basis:11rem}.t4cw-gifts h3{font-size:2.4rem}}
@media (prefers-reduced-motion:reduce){.t4cw-words[data-written]{animation:none;-webkit-mask:none;mask:none}.t4cw-days button::after,.t4cw-shot img{transition:none}}
[data-bk-motion=reduce] .t4cw-words[data-written]{animation:none;-webkit-mask:none;mask:none}
`;
