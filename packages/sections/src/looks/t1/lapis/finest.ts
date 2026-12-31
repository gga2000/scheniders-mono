// Where a photo has the most to look at: the stone of a ring, the dial of a
// watch, the engraving of a pendant. The magnifying glass goes there.

import { between, type Point } from "./lens-motion";

/** The photo is read this small: it is the place that counts, not the picture. */
const SIDE = 32;
/** A photo is taken of what stands in its middle: this far from there (a share
 *  of the photo) detail counts a third. */
const MIDDLE = 0.32;
/** What stands out from the rest by its colour, a stone in its gold or a dial in
 *  its steel, goes before what does not, which still counts this much. */
const ALIKE = 0.3;

/** Our own example photos, where it is known: the veins of the stone, the
 *  engraving, the crossing hoops, the watch's hands, the flower on the hook, the
 *  shine on the bangle, the gold flecks in the lapis. */
const OURS: Record<string, Point> = {
  p1: { x: 0.47, y: 0.19 },
  p2: { x: 0.5, y: 0.85 },
  p3: { x: 0.5, y: 0.64 },
  p4: { x: 0.47, y: 0.47 },
  p5: { x: 0.665, y: 0.455 },
  p6: { x: 0.48, y: 0.69 },
  p7: { x: 0.47, y: 0.47 },
  p8: { x: 0.52, y: 0.43 },
};
export const ofOurs = (photo: HTMLImageElement): Point | undefined =>
  OURS[/t1_lapis\/(p\d)\.webp/.exec(decodeURIComponent(photo.currentSrc))?.[1] ?? ""];

/** The spot as shares of the photo's width and height, or with `square` of the
 *  square in its middle. `reach` is what the glass takes in, as such a share.
 *  Null for a photo the browser may not read: one that another site keeps. */
export function finest(photo: HTMLImageElement, reach: number, square = false): Point | null {
  if (!photo.complete || !photo.naturalWidth || new URL(photo.currentSrc, location.href).origin !== location.origin) return null;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIDE;
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen) return null;
  // The whole photo is drawn, and what is not wanted falls outside the canvas.
  // A part of it would have to be given in the file's own pixels, and a phone
  // tells only how large the photo is on its page.
  const short = Math.min(photo.naturalWidth, photo.naturalHeight);
  const wide = square ? (SIDE * photo.naturalWidth) / short : SIDE;
  const tall = square ? (SIDE * photo.naturalHeight) / short : SIDE;
  pen.drawImage(photo, (SIDE - wide) / 2, (SIDE - tall) / 2, wide, tall);
  const { data } = pen.getImageData(0, 0, SIDE, SIDE);
  /** How much two points of the piece differ. Its outline is no detail: there
   *  one of the two is empty. */
  const differ = (a: number, b: number) =>
    ((Math.abs(data[a] - data[b]) + Math.abs(data[a + 1] - data[b + 1]) + Math.abs(data[a + 2] - data[b + 2])) * Math.min(data[a + 3], data[b + 3])) / 255;
  const within = (points: number[]) => {
    let detail = 0;
    let solid = 0;
    const colour = [0, 0, 0];
    for (const at of points) {
      const here = data[at + 3] / 255;
      solid += here;
      for (let k = 0; k < 3; k++) colour[k] += data[at + k] * here;
      if (at % (SIDE * 4) < (SIDE - 1) * 4) detail += differ(at, at + 4);
      if (at < SIDE * (SIDE - 1) * 4) detail += differ(at, at + SIDE * 4);
    }
    return { detail, cover: solid / points.length, colour: colour.map((c) => c / (solid || 1)) };
  };

  const half = Math.max(1, Math.round((reach * SIDE) / 2));
  const all = within(Array.from({ length: SIDE * SIDE }, (_, i) => i * 4)).colour;
  const round: Point[] = [];
  for (let y = -half; y < half; y++) for (let x = -half; x < half; x++) if (x * x + y * y <= half * half) round.push({ x, y });
  let best = 0;
  let spot: Point | null = null;
  for (let y = half; y < SIDE - half; y++) {
    for (let x = half; x < SIDE - half; x++) {
      const { detail, cover, colour } = within(round.map((p) => ((y + p.y) * SIDE + x + p.x) * 4));
      const apart = colour.reduce((sum, c, k) => sum + Math.abs(c - all[k]), 0) / 765;
      const middle = Math.exp(-((x / SIDE - 0.5) ** 2 + (y / SIDE - 0.5) ** 2) / MIDDLE ** 2);
      const worth = detail * cover * (ALIKE + apart) * middle;
      if (worth > best) {
        best = worth;
        spot = { x: (x + 0.5) / SIDE, y: (y + 0.5) / SIDE };
      }
    }
  }
  return spot;
}

/** How much closer a shop's own photo is brought under the opening's glass.
 *  No closer: should the piece not be its finest part, it is still in sight. */
const CLOSER = 1.25;
/** What is looked for there: about as large as a ring on a phone photo. */
const PIECE = 0.24;

/** A shop's own photo has the counter in it, or the hand that holds the piece.
 *  Seen through the glass it opens on the piece itself: `photo` fills a square
 *  box, and its finest part comes as near to the middle as the photo reaches. */
export function openOnPiece(photo: HTMLImageElement) {
  const fine = finest(photo, PIECE, true);
  if (!fine) return;
  const most = 0.5 - 0.5 / CLOSER;
  const x = between(fine.x - 0.5, -most, most) * 100;
  const y = between(fine.y - 0.5, -most, most) * 100;
  photo.style.transformOrigin = `${50 + x}% ${50 + y}%`;
  photo.style.transform = `translate(${-x}%,${-y}%) scale(${CLOSER})`;
}
