import type { ProductTile } from "../shell/product-tile";

/** A piece with the shop's own measurements, cm, seen from the front. */
export interface FitPiece extends ProductTile {
  w: number;
  h: number;
}

export const WALL_MIN = 100;
export const WALL_MAX = 700;

const widthOf = (pieces: { w: number }[]) => pieces.reduce((sum, p) => sum + p.w, 0);

/** Centimetres of wall left beside the pieces; below zero they do not fit. */
export const spaceLeft = (wall: number, pieces: { w: number }[]): number => Math.round((wall - widthOf(pieces)) * 10) / 10;

/** The shortest wall a room opens with: one chair still stands in a room. */
const ROOM_WALL = 220;

/** A wall the pieces stand on with a step of room around them. */
export function startWall(pieces: { w: number }[]): number {
  const wanted = Math.ceil((widthOf(pieces) * 1.45) / 10) * 10;
  return Math.min(WALL_MAX, Math.max(ROOM_WALL, wanted));
}

/** How much of the wall's height is drawn: enough for the 200 cm mark, and
 *  a hand's width above a taller wardrobe. */
export const wallHeight = (pieces: { h: number }[]): number => Math.max(230, ...pieces.map((p) => p.h + 20));

/** Where each piece starts along the wall: spread evenly when they fit,
 *  pushed against each other from the first corner when they do not. */
export function standAt(wall: number, pieces: { w: number }[]): number[] {
  const gap = Math.max(0, spaceLeft(wall, pieces)) / (pieces.length + 1);
  let x = 0;
  return pieces.map((p) => {
    x += gap;
    const at = x;
    x += p.w;
    return at;
  });
}
