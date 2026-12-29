// An order's road to the door. A van comes out of the stop the order was at and
// drives to the one it is at now: the road fills behind it, the small stops on
// its way open into lit ones as it leaves them, and its own stop opens as it
// drives in; the last one is a house whose door lights. The page draws its
// stops, these are the parts that move.
//
// Styles only, so it plays from the first paint and nothing waits for it. It ends
// in what the page shows without it, which is all there is when less motion is
// asked for.

import { useState, type CSSProperties } from "react";
import { cn } from "./utils";
import { VAN_SHELL, VAN_WHEELS, VAN_WINDOW } from "./van-shape";

/** The drive's pace, as the two handles of a cubic-bezier: off without a jerk, a long brake. */
const PACE = { x1: 0.45, y1: 0, x2: 0.25, y2: 1 };
/** Share of the drive at which its last stop opens: the van is there but for its last few pixels. */
const THERE = 0.8;
/** A stop on the way opens once the van has cleared it: this far on the road to the next one. */
const CLEAR = 0.3;

export interface Road {
  /** The stop it leaves and the one it goes to, counted from 0. */
  from: number;
  to: number;
}

/**
 * The drive to show: from the first stop when the page opens, and from the stop
 * it stood at when the order moves on while the page is open. An order that is
 * put back a step does not drive backwards.
 */
export function useRoad(at: number): Road {
  const [road, setRoad] = useState<Road>({ from: 0, to: at });
  if (road.to === at) return road;
  const next = { from: Math.min(road.to, at), to: at };
  setRoad(next);
  return next;
}

/** What the parts read from the element around them. `last` is the number of the last stop. */
export function roadStyle({ from, to }: Road, last: number): CSSProperties {
  return {
    "--road-from": from / last,
    "--road-to": to / last,
    "--road-wait": "0.15s",
    "--road-ms": `calc(var(--bk-duration-base) * ${2.2 + 1.2 * (to - from)})`,
    "--road-turns": `${-3.7 * (to - from)}turn`,
  } as CSSProperties;
}

/**
 * For the lit disc of a stop: it opens as the van leaves it, or drives into it,
 * and its icon (`bk-road-sign`) follows. Nothing for a stop that was lit before.
 */
export function roadStop({ from, to }: Road, stop: number): { className?: string; style?: CSSProperties } {
  if (stop <= from || stop > to) return {};
  const share = stop === to ? THERE : passes((stop - from + CLEAR) / (to - from));
  return { className: "bk-road-stop", style: { "--road-at": `calc(var(--road-wait) + var(--road-ms) * ${share.toFixed(3)})` } as CSSProperties };
}

/** Under that disc, until it opens: a small stop on the road, in the road's own colour. The colour lets what is under it through, so the card's comes first. */
export function RoadDot() {
  return (
    <span className="absolute inset-0 m-auto h-3 w-3 rounded-bk-pill bg-bk-surface-alt">
      <span className="absolute inset-0 rounded-[inherit] bg-bk-divider" />
    </span>
  );
}

/** When the van passes a point of its way: the drive's curve read backwards. Both from 0 to 1. */
function passes(way: number): number {
  const curve = (a: number, b: number, s: number) => 3 * (1 - s) ** 2 * s * a + 3 * (1 - s) * s ** 2 * b + s ** 3;
  let [low, high] = [0, 1];
  for (let i = 0; i < 20; i += 1) {
    const middle = (low + high) / 2;
    if (curve(PACE.y1, PACE.y2, middle) < way) low = middle;
    else high = middle;
  }
  return curve(PACE.x1, PACE.x2, low);
}

/** The road from the middle of the first stop to the middle of the last; it lies under the stops. */
export function RoadLine({ rtl, className }: { rtl: boolean; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("absolute bg-bk-divider", rtl && "-scale-x-100", className)}>
      <style href="bk-order-road" precedence="bk-sections">
        {CSS}
      </style>
      <span className="bk-road-done absolute inset-0 bg-bk-ink" />
    </span>
  );
}

/** The van, over the stops. Its box is the road's length; its wheels stand on the box's lower edge. */
export function RoadVan({ road, rtl, className }: { road: Road; rtl: boolean; className?: string }) {
  if (road.from === road.to) return null;
  return (
    <span aria-hidden="true" className={cn("pointer-events-none absolute", rtl && "-scale-x-100", className)}>
      <span className="bk-road-ride absolute inset-x-0 bottom-0">
        <svg viewBox="-9 -149 320 149" fill="none" focusable="false" className="bk-road-van absolute bottom-0 left-0 -ml-6 w-12 overflow-visible">
          <path d={VAN_SHELL} className="fill-bk-primary stroke-bk-surface-alt" strokeWidth="18" paintOrder="stroke" />
          <path d="M0-44H302V-26C302-21 299-18 294-18H8C3-18 0-21 0-26Z" className="fill-bk-primary-active" />
          <path d={VAN_WINDOW} className="fill-bk-on-primary" />
          {VAN_WHEELS.map((x) => (
            <g key={x} transform={`translate(${x} -23)`}>
              <circle r="23" className="fill-bk-ink" />
              <path d="M-11 0H11M0-11V11" className="bk-road-wheel stroke-bk-surface" strokeWidth="6" strokeLinecap="round" />
            </g>
          ))}
        </svg>
      </span>
    </span>
  );
}

/** The disc of the last stop once the order is there: a dark house when the van drives up, then its light comes on. */
export function RoadHome() {
  return (
    <>
      <span className={cn(HOME, "bk-road-night bg-bk-ink text-bk-surface")}>
        <House />
      </span>
      <span className={cn(HOME, "bk-road-light bg-bk-primary text-bk-on-primary")}>
        <House />
      </span>
    </>
  );
}

const HOME = "absolute inset-0 flex items-center justify-center rounded-[inherit]";

/** The kit's own house icon, with a door that can light. */
function House() {
  return (
    <svg viewBox="0 -960 960 960" focusable="false" className="bk-road-sign h-[26px] w-[26px]">
      <path d="M160-120v-480l320-240 320 240v480H560v-280H400v280H160Z" fill="currentColor" />
      <path d="M400-400h160v280H400Z" fill="#ffb52e" className="bk-road-door" />
    </svg>
  );
}

const DRIVE = `cubic-bezier(${PACE.x1},${PACE.y1},${PACE.x2},${PACE.y2})`;

const CSS = `
.bk-road-done { transform: scaleX(var(--road-to)); transform-origin: 0 0; }
.bk-road-ride { transform: translateX(calc(var(--road-to) * 100%)); }
.bk-road-van { opacity: 0; transform-origin: 50% 90%; }
.bk-road-wheel { transform-box: fill-box; transform-origin: 50% 50%; }
.bk-road-night { opacity: 0; }
@media (prefers-reduced-motion: no-preference) {
  .bk-road-done { animation: bk-road-done var(--road-ms) ${DRIVE} var(--road-wait) backwards; }
  .bk-road-ride { animation: bk-road-ride var(--road-ms) ${DRIVE} var(--road-wait) backwards; }
  .bk-road-wheel { animation: bk-road-wheel var(--road-ms) ${DRIVE} var(--road-wait) backwards; }
  .bk-road-van {
    opacity: 1;
    animation:
      bk-road-out 0.3s cubic-bezier(.2,.8,.3,1.1) var(--road-wait) backwards,
      bk-road-lean var(--road-ms) linear var(--road-wait),
      bk-road-in 0.17s cubic-bezier(.5,0,.9,.6) calc(var(--road-wait) + var(--road-ms) * ${THERE} + 0.03s) forwards;
  }
  .bk-road-stop { animation: bk-road-stop 0.46s cubic-bezier(.3,1.5,.5,1) var(--road-at) backwards; }
  .bk-road-stop .bk-road-sign { animation: bk-road-sign 0.34s cubic-bezier(.3,1.5,.5,1) calc(var(--road-at) + 0.16s) backwards; }
  /* Dark until the light has filled the disc: 0.62s to its start, 0.42s for itself. */
  .bk-road-stop .bk-road-night { animation: bk-road-night 1.04s linear var(--road-at) backwards; }
  .bk-road-stop .bk-road-light { animation: bk-road-light 0.42s cubic-bezier(.4,0,.2,1) calc(var(--road-at) + 0.62s) backwards; }
  .bk-road-stop .bk-road-night .bk-road-door { animation: bk-road-door 0.34s linear calc(var(--road-at) + 0.38s) backwards; }
}
[data-bk-motion="reduce"] :is(.bk-road-done, .bk-road-ride, .bk-road-wheel, .bk-road-van, .bk-road-stop, .bk-road-stop *) { animation: none; }
[data-bk-motion="reduce"] .bk-road-van { opacity: 0; }
@keyframes bk-road-done { from { transform: scaleX(var(--road-from)); } }
@keyframes bk-road-ride { from { transform: translateX(calc(var(--road-from) * 100%)); } }
@keyframes bk-road-wheel { from { rotate: var(--road-turns); } }
@keyframes bk-road-out { from { opacity: 0; scale: 0.4; } }
@keyframes bk-road-in { to { opacity: 0; scale: 0.4; } }
@keyframes bk-road-lean { 14% { rotate: -4deg; } 34% { rotate: 0deg; } 56% { rotate: 3deg; } 88% { rotate: 0deg; } }
@keyframes bk-road-stop { from { opacity: 0; scale: 0.3; } 15% { opacity: 1; } }
@keyframes bk-road-sign { from { opacity: 0; scale: 0.5; } }
@keyframes bk-road-door { from { opacity: 0; } 20% { opacity: 1; } 45% { opacity: 0.25; } to { opacity: 1; } }
@keyframes bk-road-night { from, to { opacity: 1; } }
@keyframes bk-road-light { from { clip-path: circle(0% at 50% 66%); } to { clip-path: circle(72% at 50% 66%); } }
`;
