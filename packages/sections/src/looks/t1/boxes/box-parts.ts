// The colour rhythm of the shoe boxes: the opening's tower and the cards.

export type BoxTone = "dark" | "blue";

/** The boxes of the tower: blue and dark by turns. */
export const boxTone = (i: number): BoxTone => (i % 2 === 0 ? "blue" : "dark");

/** Two dark, two blue, one of each: a rhythm that never falls into a
 *  chessboard on two, three or four columns. */
const GRID_RHYTHM: readonly BoxTone[] = ["blue", "dark", "dark", "blue", "blue", "dark"];
export const gridTone = (i: number): BoxTone => GRID_RHYTHM[i % GRID_RHYTHM.length];
