// How a few things lie in a gift box: big when they are few, leaning a
// little and touching at the corners when they are many, never in rows.

export interface Lies {
  /** Middle of the thing, as parts of the box's inside. */
  x: number;
  y: number;
  /** Its width, as a part of the inside's width. */
  w: number;
  turn: number;
}

const PACKED: readonly (readonly Lies[])[] = [
  [{ x: 0.5, y: 0.5, w: 0.76, turn: -2 }],
  [
    { x: 0.35, y: 0.29, w: 0.6, turn: -4 },
    { x: 0.65, y: 0.71, w: 0.6, turn: 3 },
  ],
  [
    { x: 0.29, y: 0.25, w: 0.5, turn: -4 },
    { x: 0.73, y: 0.33, w: 0.5, turn: 3 },
    { x: 0.45, y: 0.74, w: 0.54, turn: -1.5 },
  ],
  [
    { x: 0.27, y: 0.26, w: 0.48, turn: -3 },
    { x: 0.74, y: 0.24, w: 0.48, turn: 2.5 },
    { x: 0.26, y: 0.74, w: 0.48, turn: 2 },
    { x: 0.73, y: 0.75, w: 0.48, turn: -3 },
  ],
  [
    { x: 0.25, y: 0.19, w: 0.42, turn: -4 },
    { x: 0.75, y: 0.2, w: 0.42, turn: 3 },
    { x: 0.5, y: 0.5, w: 0.44, turn: -1.5 },
    { x: 0.25, y: 0.81, w: 0.42, turn: 3 },
    { x: 0.75, y: 0.81, w: 0.42, turn: -3 },
  ],
  [
    { x: 0.26, y: 0.18, w: 0.41, turn: -3 },
    { x: 0.74, y: 0.17, w: 0.41, turn: 2.5 },
    { x: 0.25, y: 0.5, w: 0.41, turn: 2 },
    { x: 0.75, y: 0.5, w: 0.41, turn: -2.5 },
    { x: 0.27, y: 0.82, w: 0.41, turn: -1.5 },
    { x: 0.74, y: 0.83, w: 0.41, turn: 3 },
  ],
];

/** As many things as one box holds. */
export const FITS = PACKED.length;

export const packed = (count: number): readonly Lies[] => PACKED[Math.min(count, FITS) - 1] ?? [];
