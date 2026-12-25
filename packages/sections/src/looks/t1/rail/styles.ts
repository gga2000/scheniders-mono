// The rail look's own CSS. Strings only, kept out of the client modules so
// server sections can read them.

/** The rail, the wire and the hung plate: used by the opening, the cards,
 *  the header, the footer and the length guide. */
export const RAIL_CSS = `
/* The wall behind the opening rail and the length guide: the page, shaded with its own green. */
.ra-wall,.ra-room{--ra-wall:color-mix(in srgb,var(--bk-surface) 84%,var(--bk-primary));background:var(--ra-wall)}
.ra-rail{height:5px;background:linear-gradient(#77735c,#c9c5ad 34%,#7d7961 64%,#4f4b39);pointer-events:none}
.ra-wire{position:absolute;overflow:visible;fill:none;stroke:#6b675a;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
.ra-frame{position:relative;display:block;overflow:hidden;background:var(--bk-surface-alt);box-shadow:0 22px 28px -20px rgb(44 49 21/.5)}
.ra-frame[data-cut]{overflow:visible;background:none;box-shadow:none}
.ra-frame[data-cut] .ra-shade{display:none}
.ra-hang{position:relative;display:block;transform-origin:50% -7px}
.ra-clip{padding-top:30px}
@keyframes ra-settle{0%{rotate:0deg}16%{rotate:1.7deg}38%{rotate:-1.1deg}60%{rotate:.6deg}80%{rotate:-.25deg}100%{rotate:0deg}}
@media (prefers-reduced-motion:no-preference){
@media (hover:hover){.ra-card:hover .ra-hang{animation:ra-settle 1.5s ease-out}}
}
[data-bk-motion="reduce"] .ra-hang{animation:none!important}
`;

/** Cards hang from one rail per row that runs past both screen edges. */
export const GRID_CSS = `
.schn-section:has(.ra-card){overflow-x:clip}
.ra-card{position:relative;padding-top:26px}
.ra-card>.ra-rail{position:absolute;top:16px;left:-100vw;right:-100vw}
`;

// ---------------------------------------------------------------------
// The opening rail
// ---------------------------------------------------------------------
// Three drawings of one list. Plain: a snap row of whole plates (no scroll
// timelines, or reduced motion). Phone with scroll timelines: the scroll
// position turns each plate, so nothing listens to scrolling. Computer: the
// whole rail stands still and the piece in \`data-side="on"\` opens.
//
// Every plate turns about its hanger with the vanishing point at the rail,
// so the top edge stays on the rail at any angle. All turn the same way, as
// clothes on a real rail do, near edge over the previous one.
//
// The turning list scrolls left to right in every language, its pieces laid
// out from the right in Arabic by `order`: Chrome counts a view timeline
// from the wrong end in a right-to-left scroller (seen in 159).

/** Items per screen width on a phone; the row below is measured in it. */
const PER_SCREEN = 5;
const STEP = 100 / (PER_SCREEN + 1);

/** A plate's place \`d\` pieces away from the middle, in plate widths, less
 *  the distance the scroll itself has already moved it. */
function turnFrames(): string {
  const frames: string[] = [];
  for (let d = 3; d >= -3; d -= 0.5) {
    const far = Math.abs(d);
    const sign = Math.sign(d);
    const near = far < 1 ? far : 1;
    const plates = far <= 1 ? 0.6 * far : 0.6 + 0.26 * (far - 1);
    const x = `calc(${sign}*(var(--w)*${plates.toFixed(3)} - var(--p)*${far}))`;
    const swing = Number.isInteger(d) ? 0 : far === 0.5 ? 1.8 : 2.4;
    frames.push(
      `${(50 - d * STEP).toFixed(3)}%{transform:translateX(${x}) perspective(9000px) rotateY(${58 * near}deg) rotateZ(${swing}deg)}`,
    );
  }
  return frames.join("");
}

const around = (d: number) => `${(50 - d * STEP).toFixed(3)}%,${(50 + d * STEP).toFixed(3)}%`;

export const OPENING_CSS = `
.ra-room{--top:16px;--h:clamp(290px,calc(100svh - 326px),620px);--w:min(62vw,calc((var(--h) - var(--drop))*var(--ar)));--ph:calc(var(--w)/var(--ar) + var(--drop));--cap:156px;position:relative;overflow-x:clip}
.ra-stage{position:relative}
.ra-stage>.ra-rail{position:absolute;inset-inline:0;top:var(--top)}
.ra-list{position:relative;display:flex;list-style:none;margin:0;padding:0 calc(50% - var(--w)/2);gap:14px;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;scrollbar-width:none;overscroll-behavior-x:contain}
.ra-list::-webkit-scrollbar{display:none}
.ra-i{position:relative;flex:0 0 var(--w);height:calc(var(--top) + 10px + var(--ph) + var(--cap));scroll-snap-align:center}
.ra-bare{display:none}
.ra-turn{position:absolute;top:calc(var(--top) + 10px);left:50%;width:var(--w);height:var(--ph);margin-left:calc(var(--w)/-2);transform-origin:50% -7px}
.ra-shade{position:absolute;inset:0;background:#2c3115;opacity:0;pointer-events:none}
.ra-cap{position:absolute;bottom:0;left:50%;width:var(--w);height:calc(var(--cap) - 18px);transform:translateX(-50%)}
@keyframes ra-turn{${turnFrames()}}
@keyframes ra-shade{0%,${around(1)},100%{opacity:.26}50%{opacity:0}}
@keyframes ra-cap{0%,${around(0.5)},100%{opacity:0;visibility:hidden}${around(0.2)}{opacity:1;visibility:visible}}
@keyframes ra-front{0%,${around(0.5)},100%{z-index:1}${around(0.49)}{z-index:3}}
@media (max-width:1023px) and (prefers-reduced-motion:no-preference){@supports (animation-timeline:view()){
[data-bk-motion]:not([data-bk-motion="reduce"]) .ra-room{
.ra-list{--p:calc(100vw/${PER_SCREEN});direction:ltr;padding:0;gap:0}
.ra-i{order:var(--o);flex-basis:${100 / PER_SCREEN}%;view-timeline:--ra inline;animation:ra-front linear both;animation-timeline:--ra}
.ra-i[data-enter]{scroll-initial-target:nearest}
.ra-bare{display:block;scroll-snap-align:none}
.ra-bare[data-only="wide"]{display:none}
.ra-turn{animation:ra-turn linear both;animation-timeline:--ra;will-change:transform}
.ra-shade{animation:ra-shade linear both;animation-timeline:--ra}
.ra-cap{width:min(84vw,360px);animation:ra-cap linear both;animation-timeline:--ra}
.ra-i[data-side="on"] .ra-hang{animation:ra-settle 1.5s ease-out}
}}}
@media (min-width:1024px){
.ra-room{--top:20px;--h:clamp(340px,calc(100svh - 400px),780px);--w:min(25vw,calc((var(--h) - var(--drop))*var(--ar)));--g:min(9.8vw,calc(var(--w)*.52));--cap:168px}
.ra-list{overflow:visible;padding:0;gap:0;justify-content:center}
.ra-i{flex-basis:var(--g);z-index:1}
.ra-i[data-side="on"]{z-index:3}
.ra-bare{display:block}
.ra-bare[data-only="phone"]{display:none}
.ra-turn{transform:translateX(calc(var(--dir)*var(--push,0)*var(--w)*.27)) perspective(9000px) rotateY(calc(var(--dir)*46deg))}
.ra-i[data-side="before"]{--push:-1}
.ra-i[data-side="after"]{--push:1}
.ra-i[data-side="on"] .ra-turn{transform:translateX(0px) perspective(9000px) rotateY(0deg)}
.ra-shade{opacity:.12}
.ra-i[data-side="on"] .ra-shade{opacity:0}
.ra-cap{width:max(var(--w),280px);opacity:0;visibility:hidden}
.ra-i[data-side="on"] .ra-cap{opacity:1;visibility:visible}
}
/* A short laptop window: less air over the title and a looser rail, so the
   open piece's price and button are on the first screen. */
@media (min-width:1024px) and (max-height:830px){
.ra-room{--h:clamp(250px,calc(100svh - 345px),440px);--g:min(9.8vw,calc(var(--w)*.62));--cap:150px;padding-top:.75rem}
.ra-room h1{font-size:clamp(36px,6.6svh,52px)}
}
@media (min-width:1024px) and (prefers-reduced-motion:no-preference){
.ra-turn{transition:transform 1s linear(0,.3 8%,.78 19%,1.04 29%,1.07 36%,1.02 50%,.99 64%,1)}
.ra-shade{transition:opacity .5s}
.ra-cap{transition:opacity .35s .12s}
.ra-i[data-side="on"] .ra-hang{animation:ra-settle 1.6s .1s ease-out}
}
[data-bk-motion="reduce"] .ra-room :is(.ra-turn,.ra-shade,.ra-cap){transition:none}
`;
