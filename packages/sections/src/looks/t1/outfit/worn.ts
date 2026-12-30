// What somebody is buying, put together the way it is worn: what goes over the
// body, under it what goes on the legs, and the shoes on the floor. A second
// shirt starts a second outfit beside the first. Only the template's own
// example photos can stand so, because they are cut out; a shop's photos have
// their backgrounds and stand side by side. Pure, tested on its own.

import { isCutOut } from "../cutout";

/** Our example clothes are numbered by where they are worn, four to a place:
 *  over the body, on the legs, on the feet. */
const NUMBER = /\/t1_outfit\/p(\d+)\.webp$/;
const PLACES = 3;
const placeOf = (photo: string): number => Math.min(PLACES - 1, Math.floor((Number(NUMBER.exec(photo)?.[1] ?? 1) - 1) / 4));

/** How large each place is drawn, and how far under it the next one starts: a
 *  shirt falls over the waist, trousers over the shoes. In figure widths. */
const SIZE = [0.8, 1, 0.6];
const NEXT = [
  [0, 0.515, 0.66],
  [0, 0, 0.715],
];
/** Where a figure that ends with this place stops. */
const END = [0.78, 1, 0.5];

export interface WornPiece {
  photo: string;
  place: number;
  size: number;
  /** From the top of the figure, in figure widths. */
  at: number;
}

export interface Dressed {
  outfits: WornPiece[][];
  /** The height of the figure, in figure widths. */
  high: number;
}

/** The photos as outfits; nothing when one of them has a background. */
export function dress(photos: readonly string[]): Dressed | null {
  if (photos.length === 0 || !photos.every(isCutOut)) return null;
  const worn = Array.from({ length: PLACES }, (_, place) => ({ place, list: photos.filter((p) => placeOf(p) === place) })).filter((x) => x.list.length > 0);
  const starts = worn.map((_, i) => worn.slice(0, i).reduce((down, x, j) => down + (NEXT[x.place]?.[worn[j + 1]?.place ?? 0] ?? 0), 0));
  const outfits = Array.from({ length: Math.max(...worn.map((x) => x.list.length)) }, (_, n) =>
    worn.flatMap(({ place, list }, i) => {
      const photo = list[n];
      return photo ? [{ photo, place, size: SIZE[place] ?? 1, at: starts[i] ?? 0 }] : [];
    }),
  );
  return { outfits, high: (starts.at(-1) ?? 0) + (END[worn.at(-1)?.place ?? 0] ?? 1) };
}
