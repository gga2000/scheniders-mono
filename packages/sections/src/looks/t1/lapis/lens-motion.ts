// How the gold magnifying glass moves, in the opening and on a product's page:
// a heavy thing on cloth. It follows the hand exactly, and when it is let go
// it comes to rest past its place by no more than a hair.

import type { RefObject } from "react";

/** How far a pointer may travel and still count as a tap (px). */
export const TAP = 6;
const PULL = 120;
const DRAG = 20;
/** How far off the hand is, in widths of the drawn glass and handle. */
const ARM = 0.75;
/** The glass with its handle is drawn this wide, in half widths of the glass. */
const DRAWN = 3.4835;

export interface Point {
  x: number;
  y: number;
}
export interface Moving extends Point {
  vx: number;
  vy: number;
}
export type Drawn<T extends HTMLElement = HTMLElement> = RefObject<T | null>;

export const still = (): Moving => ({ x: 0, y: 0, vx: 0, vy: 0 });
export const between = (v: number, from: number, to: number) => Math.min(Math.max(v, from), Math.max(from, to));
export const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const middleOf = (el: HTMLElement): Point => ({ x: el.offsetLeft, y: el.offsetTop });
/** The nearest point of a box drawn by the stylesheet. */
export const inside = (p: Point, box: HTMLElement): Point => ({
  x: between(p.x, box.offsetLeft, box.offsetLeft + box.offsetWidth),
  y: between(p.y, box.offsetTop, box.offsetTop + box.offsetHeight),
});

/** Half the width of the glass, from the drawing of it with its handle. */
export const radiusOf = (drawn: HTMLElement) => drawn.offsetWidth / DRAWN;

/** One step of the spring that lays it down. */
export function pull(p: Moving, to: Point, dt: number) {
  p.vx += ((to.x - p.x) * PULL - p.vx * DRAG) * dt;
  p.vy += ((to.y - p.y) * PULL - p.vy * DRAG) * dt;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
}
export const rests = (p: Moving, to: Point) => apart(p, to) < 0.2 && Math.hypot(p.vx, p.vy) < 4;

/** How far the handle turns so that it keeps pointing at the hand that holds
 *  it, which stays off to the lower left of `home` (lower right in a page
 *  read from the left: `side` 1). `drawn` is the glass with its handle. */
export function leaning(at: Point, home: Point, drawn: HTMLElement, side: 1 | -1): number {
  const arm = drawn.offsetWidth * ARM;
  return side * (Math.atan2(home.y + arm - at.y, arm + side * (home.x - at.x)) * (180 / Math.PI) - 45);
}
