// Where a photo has the most to look at: the stone of a ring, the dial of a
// watch, the engraving of a pendant. The magnifying glass goes there.

import { between, type Point } from "./lens-motion";

/** The photo is read this small: it is the place that counts, not the picture. */
const SIDE = 32;
/** A photo is taken of what stands in its middle: this far from there (a share
 *  of the photo) detail counts a third. */
const MIDDLE = 0.32;

/** The spot as shares of the photo's width and height, or with `square` of the
 *  square in its middle. `reach` is what the glass takes in, as such a share.
 *  Null for a photo the browser may not read: one that another site keeps. */
export function finest(photo: HTMLImageElement, reach: number, square = false): Point | null {
  if (!photo.complete || !photo.naturalWidth || new URL(photo.currentSrc, location.href).origin !== location.origin) return null;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIDE;
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen) return null;
  const whole = { x: photo.naturalWidth, y: photo.naturalHeight };
  const part = square ? { x: Math.min(whole.x, whole.y), y: Math.min(whole.x, whole.y) } : whole;
  pen.drawImage(photo, (whole.x - part.x) / 2, (whole.y - part.y) / 2, part.x, part.y, 0, 0, SIDE, SIDE);
  const { data } = pen.getImageData(0, 0, SIDE, SIDE);
  /** How much two points of the piece differ. Its outline is no detail: there
   *  one of the two is empty. */
  const differ = (a: number, b: number) =>
    ((Math.abs(data[a] - data[b]) + Math.abs(data[a + 1] - data[b + 1]) + Math.abs(data[a + 2] - data[b + 2])) * Math.min(data[a + 3], data[b + 3])) / 255;
  const detail = (x: number, y: number) => {
    const here = (y * SIDE + x) * 4;
    return differ(here, here + 4) + differ(here, here + SIDE * 4);
  };

  const half = Math.max(1, Math.round((reach * SIDE) / 2));
  let best = 0;
  let spot: Point | null = null;
  for (let y = half; y < SIDE - half; y++) {
    for (let x = half; x < SIDE - half; x++) {
      let sum = 0;
      for (let j = -half; j < half; j++) for (let i = -half; i < half; i++) if (i * i + j * j <= half * half) sum += detail(x + i, y + j);
      sum *= Math.exp(-((x / SIDE - 0.5) ** 2 + (y / SIDE - 0.5) ** 2) / MIDDLE ** 2);
      if (sum > best) {
        best = sum;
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
