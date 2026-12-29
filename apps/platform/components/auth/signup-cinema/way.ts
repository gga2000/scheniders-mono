/** 0 before `from`, 1 after `to`, and the part of the way between them. */
export const way = (x: number, from: number, to: number): number => Math.min(Math.max((x - from) / (to - from), 0), 1);

/** A way that starts and ends softly. */
export const softly = (t: number): number => t * t * (3 - 2 * t);
