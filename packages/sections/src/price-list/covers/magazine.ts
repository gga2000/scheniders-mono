import { ground, photoInRect, type CoverArt, type CoverBox } from "../cover-art";

const INK = "#14110f";

/** Photos cut to different sizes that never line up. */
const CUTS: Record<number, CoverBox[]> = {
  1: [{ left: 0, top: 0, width: 590, height: 630 }],
  2: [{ left: 0, top: 54, width: 336, height: 522 }, { left: 360, top: 0, width: 286, height: 430 }],
  3: [{ left: 0, top: 54, width: 336, height: 522 }, { left: 360, top: 0, width: 262, height: 300 }, { left: 360, top: 324, width: 340, height: 306 }],
};

const words = (photos: number): CoverBox =>
  photos === 0 ? { left: 90, top: 90, width: 1020, height: 450 } : photos === 1 ? { left: 650, top: 90, width: 490, height: 450 } : photos === 2 ? { left: 700, top: 90, width: 440, height: 450 } : { left: 750, top: 90, width: 390, height: 450 };

/** «المجلة»: the name as a masthead between two rules. */
export const MAGAZINE_COVER: CoverArt = {
  font: { file: "alyamama/full-900.ttf", name: "Alyamama900", kurdish: false, scale: 1.3, leading: 0.86 },
  ink: "#f0431c",
  quiet: INK,
  scene: (photos) => {
    const { left, width } = words(photos.length);
    return ground("#f3f0e8") + photos.map((href, i) => photoInRect(href, `p${i}`, CUTS[photos.length][i])).join("") + ground(INK, { left, top: 54, width, height: 12 }) + ground(INK, { left, top: 572, width, height: 4 });
  },
  words,
};
