import { drawn, around, ground, photoInCircle, type CoverArt, type CoverBox } from "../cover-art";
import { BOW, CHERRY, LACE } from "../looks/bow";

/** Middles of the doilies, and how large they are, by how many there are. */
const DOILIES: Record<number, { size: number; at: Array<[x: number, y: number]> }> = {
  1: { size: 520, at: [[316, 322]] },
  2: { size: 318, at: [[200, 226], [474, 408]] },
  3: { size: 276, at: [[178, 196], [452, 196], [316, 434]] },
};

const words = (photos: number): CoverBox =>
  photos === 0 ? { left: 150, top: 190, width: 900, height: 350 } : photos === 1 ? { left: 610, top: 190, width: 510, height: 350 } : { left: 650, top: 190, width: 470, height: 350 };

/** «الفيونكة»: a card tied with a ribbon, products on lace. */
export const BOW_COVER: CoverArt = {
  font: { file: "lemonada/full.ttf", name: "Lemonada700", kurdish: false },
  ink: CHERRY,
  quiet: "#5b1322",
  scene: (photos) => {
    const { left, width } = words(photos.length);
    return (
      ground("#f9dadf") +
      `<rect x="22" y="22" width="1156" height="586" rx="40" fill="none" stroke="${CHERRY}" stroke-width="7"/>` +
      drawn(BOW, { left: left + width / 2 - 135, top: 4, width: 270, height: 171 }) +
      photos
        .map((href, i) => {
          const { size, at } = DOILIES[photos.length];
          return drawn(LACE, around(...at[i], size)) + photoInCircle(href, `p${i}`, ...at[i], size * 0.72);
        })
        .join("")
    );
  },
  words,
};
