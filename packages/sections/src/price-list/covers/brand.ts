import { COVER, ground, photoIn, type CoverArt, type CoverBox } from "../cover-art";
import type { ShopColours } from "../shop-colours";

const SQUARE = COVER.height / 2;

type Shape = "round" | "arch" | "leaf" | "fan";

/** The look's four plain shapes, filling a square. */
const shapeIn = (shape: Shape, left: number, top: number, size: number): string => {
  const [right, bottom, half] = [left + size, top + size, size / 2];
  if (shape === "round") return `<circle cx="${left + half}" cy="${top + half}" r="${half}"/>`;
  if (shape === "fan") return `<path d="M${left} ${bottom}A${size} ${size} 0 0 1 ${right} ${top}V${bottom}Z"/>`;
  if (shape === "arch") return `<path d="M${left} ${bottom}V${top + half}A${half} ${half} 0 0 1 ${right} ${top + half}V${bottom}Z"/>`;
  return `<path d="M${left} ${top + half}A${half} ${half} 0 0 1 ${left + half} ${top}H${right}V${top + half}A${half} ${half} 0 0 1 ${left + half} ${bottom}H${left}Z"/>`;
};

/** Which squares of the quilt hold a photo, by how many there are. The rest are plain shapes. */
const QUILTS: Record<number, Array<{ at: [column: number, row: number]; size: number; shape: Shape; behind: keyof ShopColours; photo?: number }>> = {
  1: [{ at: [0, 0], size: 2, shape: "arch", behind: "tint", photo: 0 }],
  2: [
    { at: [0, 0], size: 1, shape: "round", behind: "tint", photo: 0 },
    { at: [1, 0], size: 1, shape: "fan", behind: "dark" },
    { at: [0, 1], size: 1, shape: "leaf", behind: "soft" },
    { at: [1, 1], size: 1, shape: "arch", behind: "tint", photo: 1 },
  ],
  3: [
    { at: [0, 0], size: 1, shape: "round", behind: "tint", photo: 0 },
    { at: [1, 0], size: 1, shape: "arch", behind: "dark", photo: 1 },
    { at: [0, 1], size: 1, shape: "fan", behind: "soft" },
    { at: [1, 1], size: 1, shape: "leaf", behind: "tint", photo: 2 },
  ],
};

/** «لون متجرك»: a quilt of squares in the store's own colour. */
export const brandCover = (colours: ShopColours): CoverArt => ({
  font: { file: "alexandria/full.ttf", name: "Alexandria800", kurdish: false, leading: 1.04 },
  ink: colours.on,
  quiet: colours.on,
  scene: (photos) =>
    ground(colours.own) +
    // Rings out of the corner, as on the page's head.
    [5, 4, 3, 2, 1].map((ring) => `<circle cx="${COVER.width}" cy="0" r="${ring * 84}" fill="${ring % 2 ? colours.shade : colours.own}"/>`).join("") +
    (QUILTS[photos.length] ?? [])
      .map(({ at: [column, row], size, shape, behind, photo }) => {
        const box: CoverBox = { left: column * SQUARE, top: row * SQUARE, width: size * SQUARE, height: size * SQUARE };
        const art = shapeIn(shape, box.left, box.top, box.width);
        return ground(colours[behind], box) + (photo === undefined ? `<g fill="${colours.own}">${art}</g>` : photoIn(photos[photo], `p${photo}`, box, art));
      })
      .join(""),
  words: (photos) => (photos === 0 ? { left: 120, top: 120, width: 960, height: 420 } : { left: 676, top: 120, width: 474, height: 420 }),
});
