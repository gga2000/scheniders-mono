/** Most plates that fit around the table. */
export const SEATS = 8;

/** Plates the table is laid with, empty until something is served. */
export const LAID = 5;

/** How far a plate's middle stands from the table's, percent of its width. */
export const RING = 33.5;

/** Where plate `i` of `count` stands around the table, in degrees from the
 *  top, going the way the page reads. */
export const seatAngle = (i: number, count: number, rtl: boolean): number => (rtl ? -1 : 1) * (360 / Math.max(count, 1)) * i;

/** A plate's size against the table: large with few of them, and always
 *  small enough to leave its neighbour alone. In percent of the table. */
export function plateSize(count: number): number {
  return count <= 4 ? 33 : count <= 6 ? 30 : 25;
}
