// Where the pieces hang in the goal, and where a cord holds each of them.

import { WIDE } from "../windows";

/** The most pieces a goal holds. */
export const MOST = 4;

/** The middle of a place, from the side where reading begins and from the bar,
 *  its width and its height, in shares of the goal. */
type Place = readonly [x: number, y: number, wide: number, high: number];

/** For one piece, two, three and four. On a phone the title has the middle of
 *  the goal, or its head when one large piece takes the rest; on a computer it
 *  stands between the pieces, or beside the only one. `beside` is a computer's
 *  goal with the page's words next to it: its title has the upper corner. */
const PLACES: Record<"phone" | "wide" | "beside", readonly Place[][]> = {
  phone: [
    [[0.5, 0.62, 0.74, 0.56]],
    [[0.5, 0.215, 0.62, 0.335], [0.5, 0.8, 0.62, 0.335]],
    [[0.265, 0.215, 0.43, 0.335], [0.735, 0.215, 0.43, 0.335], [0.5, 0.8, 0.6, 0.335]],
    [[0.285, 0.21, 0.45, 0.36], [0.765, 0.205, 0.41, 0.31], [0.265, 0.805, 0.42, 0.315], [0.735, 0.8, 0.45, 0.34]],
  ],
  wide: [
    [[0.24, 0.5, 0.34, 0.82]],
    [[0.165, 0.5, 0.25, 0.78], [0.835, 0.5, 0.25, 0.78]],
    [[0.165, 0.5, 0.25, 0.78], [0.845, 0.26, 0.23, 0.44], [0.845, 0.75, 0.23, 0.44]],
    [[0.15, 0.325, 0.235, 0.53], [0.85, 0.25, 0.235, 0.4], [0.15, 0.82, 0.2, 0.33], [0.85, 0.735, 0.21, 0.45]],
  ],
  beside: [
    [[0.265, 0.5, 0.42, 0.84]],
    [[0.23, 0.5, 0.4, 0.86], [0.715, 0.725, 0.44, 0.42]],
    [[0.215, 0.5, 0.37, 0.86], [0.565, 0.73, 0.27, 0.4], [0.845, 0.745, 0.25, 0.4]],
    [[0.195, 0.275, 0.33, 0.47], [0.195, 0.755, 0.33, 0.38], [0.54, 0.735, 0.27, 0.4], [0.835, 0.745, 0.26, 0.38]],
  ],
};

const share = (n: number) => `${+(n * 100).toFixed(3)}%`;

/** The place of a piece in the shop's opening, and of the light behind it. */
const shot = (of: number, piece: number) => `[data-goal-shot="${of}"] :is(.t1k-good,.t1k-light):nth-child(${piece})`;

/** The places as rules of the look's stylesheet, for goals with 1 to 4 pieces. */
export const places = (layout: keyof typeof PLACES, place = shot): string =>
  PLACES[layout]
    .flatMap((goal, n) =>
      goal.map(
        ([x, y, wide, high], i) =>
          `${place(n + 1, i + 1)}{top:${share(y - high / 2)};inset-inline-start:${share(x - wide / 2)};width:${share(wide)};height:${share(high)};--of-high:${high}}`,
      ),
    )
    .join("");

/** A computer's goal is this share of the screen. */
const GOAL = 0.92;
/** The chosen piece is so much wider than its place: 86% of it, 1.3 times. */
const FRONT = 1.12;

/** The `sizes` of a piece's photo, sharp enough for when it is chosen. */
export function sizesAt(i: number, of: number): string {
  const wide = (layout: keyof typeof PLACES) => (PLACES[layout][of - 1]?.[i]?.[2] ?? 0.5) * FRONT * 100;
  const computer = Math.ceil(wide("wide") * GOAL);
  return `${WIDE.split(",").map((w) => `${w} ${computer}vw`).join(",")},${Math.ceil(wide("phone"))}vw`;
}

/** A point of a photo, in shares of its width and height. */
type Point = readonly [x: number, y: number];

/** What holds a piece: how much wider than high it is, and where it is tied. */
export interface Hold {
  ratio: number;
  ties: readonly Point[];
  /** The share of its place it fills, so that short trousers beside a shirt are
   *  no wider than the shirt. */
  own?: number;
}

/** A photo on a board, tied by its corners. */
export const BOARD: Hold = { ratio: 1, ties: [[0.045, 0.045], [0.955, 0.045], [0.045, 0.955], [0.955, 0.955]] };

/** The look's own example photos are cut out and hang without a board, each
 *  from the points a person would tie it by. */
export const HOLDS: Record<string, Hold> = {
  p1: { ratio: 0.832, ties: [[0.3, 0.045], [0.7, 0.045]] },
  p2: { ratio: 2.037, ties: [[0.652, 0.005], [0.93, 0.145]] },
  p3: { ratio: 1.236, ties: [[0.235, 0.005], [0.765, 0.005]] },
  p4: { ratio: 0.976, ties: [[0.14, 0.01], [0.84, 0.01]], own: 0.84 },
  p5: { ratio: 2.03, ties: [[0.62, 0.005], [0.92, 0.13]] },
  p6: { ratio: 0.768, ties: [[0.41, 0.01], [0.59, 0.01]] },
  p7: { ratio: 0.422, ties: [[0.16, 0.005], [0.84, 0.005]] },
  p8: { ratio: 1.339, ties: [[0.44, 0.01], [0.56, 0.01]] },
};

/** Which of them a photo is; nothing for any other, which gets a board. */
export const holdOf = (image: string): string | undefined => /\/t1_track\/(p[1-8])\.webp$/.exec(image)?.[1];
