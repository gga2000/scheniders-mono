import { titleLines, titleSize } from "../shell/title-size";
import { BEFORE_OTHERS } from "./laps";

// One photo, one line of words on its calm side and one field. The list
// appears only once something is written. Its shadow stays short, or it would
// darken the ground of the suggestions under it. On a short phone the photo hangs a
// little lower, so the fruit stays under the words; from a small tablet on,
// and on a phone held sideways, the wide photo and centred words take over.
// `--over` is how far it lies under a header that floats (the skin sets it).
export const BASKET_LIST_CSS = `
.t4bl{--over:0rem;--on:var(--bk-words-on-accent);--on-small:var(--on);position:relative;isolation:isolate;display:flex;flex-direction:column;min-height:calc(min(100svh,54rem) - 4.75rem + var(--over));margin-top:calc(var(--over)*-1);padding:calc(1.75rem + var(--over)) 1.25rem 46vw;background:var(--bk-accent);color:var(--on)}
.t4bl:has(>.t4bl-photo){--on:color-mix(in srgb,var(--bk-dark) 80%,black);--on-small:color-mix(in srgb,var(--bk-dark) 50%,black)}
${BEFORE_OTHERS}>* .t4bl{overflow:clip}
.t4bl-photo{position:absolute;inset:0 0 calc(-1*clamp(0px,(46rem - 100svh)/1.7,4.5rem));z-index:-1}
.t4bl-photo img{object-position:50% 100%}
.t4bl-photo .t4bl-wide{display:none}
.t4bl h1{font-family:var(--bk-font-display);font-weight:900;font-size:${titleSize("clamp(3.1rem,min(19vw,10.5svh),6.5rem)", "89vw", 3)};line-height:${titleLines(1.06)};text-wrap:balance}
.t4bl-sheet{margin-top:1.5rem;border-radius:1.9rem;background:var(--bk-surface);color:var(--bk-ink);box-shadow:0 1rem 1.6rem -1.2rem rgb(60 13 0/.55)}
.t4bl-new{display:flex;align-items:center;gap:.25rem;min-height:3.8rem;padding-inline:1.35rem .45rem}
.t4bl-new input{flex:1;min-width:0;min-height:3.8rem;background:none;border:0;outline:0;font-size:1.0625rem;font-weight:500;color:inherit;text-overflow:ellipsis}
.t4bl-new input::placeholder{color:var(--bk-ink-soft)}
.t4bl-sheet:focus-within{outline:3px solid var(--on);outline-offset:3px}
.t4bl-new button{display:grid;place-items:center;flex:none;width:2.95rem;height:2.95rem;border-radius:50%;background:var(--bk-ink);color:var(--bk-surface)}
.t4bl-tries{display:flex;flex-wrap:wrap;gap:0 1.25rem;margin-top:.5rem;padding-inline:.35rem;color:var(--on-small)}
.t4bl-tries button{display:inline-flex;align-items:center;gap:.2rem;min-height:2.75rem;font-weight:700;font-size:1.0625rem}
.t4bl-lines{padding:.6rem .6rem 0}
.t4bl-line{display:flex;align-items:center;gap:.7rem;min-height:3.9rem;padding-inline-end:.75rem;animation:t4bl-in .35s cubic-bezier(.2,.8,.2,1)}
.t4bl-line button{display:grid;place-items:center;width:2.25rem;height:2.75rem;flex:none;color:var(--bk-ink-soft)}
.t4bl-thumb{position:relative;width:3.1rem;height:3.1rem;flex:none;border-radius:.9rem;overflow:hidden}
.t4bl-thumb:has([data-name-letter]){background:var(--bk-surface-alt)}
.t4bl-what{flex:1;min-width:0;font-weight:600;line-height:1.4}
.t4bl-what small{font-weight:500}
.t4bl-line [data-t4-price]{font-family:var(--bk-font-display);font-weight:800;font-size:1.15rem;white-space:nowrap}
.t4bl-line [data-t4-price] small{font-size:.6em;font-weight:600}
.t4bl-say{font-size:.9375rem;color:var(--bk-ink-soft)}
.t4bl-miss .t4bl-what{color:var(--bk-ink-soft)}
.t4bl-go{display:flex;align-items:center;justify-content:space-between;gap:1rem;width:calc(100% - .9rem);margin:0 .45rem .45rem;min-height:3.6rem;padding-inline:1.4rem;border-radius:1.55rem;background:var(--bk-primary);color:var(--bk-on-primary);font-family:var(--bk-font-display);font-weight:800;font-size:1.125rem}
.t4bl-go:disabled{background:var(--bk-surface-alt);color:var(--bk-ink-soft)}
@keyframes t4bl-in{from{opacity:0;transform:translateY(-.6rem)}}
@media (min-width:640px){
.t4bl{align-items:center;padding-bottom:36vw;text-align:center}
.t4bl-photo{inset:0}
.t4bl-photo .t4bl-tall{display:none}.t4bl-photo .t4bl-wide{display:block}
.t4bl h1{font-size:${titleSize("clamp(3.4rem,min(11.5vw,17svh),6.5rem)", "90vw", 2)}}
.t4bl-pad{width:min(100%,38rem);margin-top:clamp(.75rem,1.6vw,1.75rem);text-align:var(--t4-side,start)}
.t4bl-tries{justify-content:center}
}
@media (min-width:900px){
.t4bl{min-height:calc(min(100svh,60rem) - 6rem + var(--over));padding:calc(clamp(6.5rem,19svh,12rem) - 6rem + var(--over)) 2rem 32vw}
.t4bl h1{font-size:${titleSize("clamp(5.5rem,9.4vw,10.5rem)", "90vw", 2)}}
}
@media (prefers-reduced-motion:reduce){.t4bl-line{animation:none}}
`;
