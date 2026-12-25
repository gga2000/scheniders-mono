import { ground, inside, photoIn, tiled, WHOLE, type CoverArt, type CoverBox } from "../cover-art";
import { LATTICE } from "../lattice";

const WINDOWS: Record<number, CoverBox> = {
  1: { left: 118, top: 66, width: 372, height: 498 },
  2: { left: 62, top: 82, width: 282, height: 466 },
  3: { left: 48, top: 104, width: 214, height: 422 },
};

/** An arched window as wide as `width`, its corners at the foot rounded by `foot`. */
const arch = ({ left, top, width, height }: CoverBox, foot: number): string => {
  const [right, bottom, round] = [left + width, top + height, width / 2];
  return `M${left} ${bottom - foot}V${top + round}A${round} ${round} 0 0 1 ${right} ${top + round}V${bottom - foot}Q${right} ${bottom} ${right - foot} ${bottom}H${left + foot}Q${left} ${bottom} ${left} ${bottom - foot}Z`;
};

/** «الشناشيل»: products in a row of windows, over the lattice. */
export const SHANASHEEL_COVER: CoverArt = {
  font: { file: "rakkas/full.ttf", name: "Rakkas", kurdish: false },
  ink: "#ffd29a",
  quiet: "#f6e3c5",
  scene: (photos) =>
    ground("#611c2b") +
    tiled([66, 66, LATTICE], "lattice", { left: 0, top: 0, width: 1200, height: 630 }) +
    photos
      .map((href, i) => {
        const box = { ...WINDOWS[photos.length], left: WINDOWS[photos.length].left + i * (WINDOWS[photos.length].width + 26) };
        return `<path d="${arch(box, 14)}" fill="#611c2b" stroke="#ffd29a" stroke-width="5"/>${photoIn(href, `p${i}`, inside(box, 12), `<path d="${arch(inside(box, 12), 6)}"/>`)}`;
      })
      .join(""),
  words: (photos) => (photos === 0 ? WHOLE : photos === 1 ? { left: 560, top: 90, width: 570, height: 450 } : photos === 2 ? { left: 700, top: 90, width: 446, height: 450 } : { left: 772, top: 90, width: 382, height: 450 }),
};
