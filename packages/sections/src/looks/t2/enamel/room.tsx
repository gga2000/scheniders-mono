// The kitchen the appliances are measured in: the opening's own tiles, its
// cupboards and its floor, all of them photos drawn `--cm` pixels to the
// centimetre (the drawing is in css.ts, ROOM). What lies on a photo has
// colours of its own, whatever the shop's are.

import { cn } from "../../../helpers/utils";

/** So many centimetres of the drawing, as a CSS length. */
export const cm = (n: number) => `calc(var(--cm) * ${n})`;

/** The photo of the cupboards: their height with the worktop, the width of one door, and what stands out past the doors at either end. */
export const CUPBOARD_CM = 90;
export const DOOR_CM = 61.8;
export const END_CM = 4.2;
/** The photo has four doors. */
export const MOST_DOORS = 4;
/** A piece stands a little in from the worktop's back edge. */
export const WORKTOP_CM = CUPBOARD_CM - 1.8;

/** From this height a piece stands on the floor, not on a cupboard. */
export const TALL_FROM_CM = 60;
/** From this one it would be a thin stripe in a square: in the list of products
 *  on a phone the first of them stands on the floor in a card of its own. */
export const TOWERS_FROM_CM = 100;

export const runWidth = (doors: number) => doors * DOOR_CM + 2 * END_CM;

export function Cupboards({ doors, className }: { doors: number; className?: string }) {
  return <span aria-hidden="true" className={cn("en-units block", className)} style={{ width: cm(runWidth(doors)) }} />;
}
