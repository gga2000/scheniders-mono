import { COVER, ground, inside, photoIn, tiled, type CoverArt, type CoverBox } from "../cover-art";
import { CAMELS, CREAM, DIAMONDS, FRINGE, GOLD, RED } from "../looks/sadu";
import type { Drawing } from "../svg";

const THREAD = 1.5;
/** Where the weave stops and the fringe begins, on both sides. */
const END = 40;
const RUG: CoverBox = { left: END, top: 0, width: COVER.width - END * 2, height: COVER.height };
/** The scale that weaves a drawing a whole number of times across the rug. */
const across = ([width]: Drawing): number => RUG.width / (width * Math.round(RUG.width / (width * THREAD)));

const FRAMES: Record<number, CoverBox[]> = {
  1: [{ left: 96, top: 122, width: 470, height: 386 }],
  2: [86, 384].map((left) => ({ left, top: 132, width: 270, height: 366 })),
  3: [76, 288, 500].map((left) => ({ left, top: 152, width: 192, height: 326 })),
};

/** A frame whose corners go in by three steps, as a loom draws them. */
const stepped = ({ left, top, width, height }: CoverBox, s = 15): string => {
  const [right, bottom] = [left + width, top + height];
  return `M${left + 3 * s} ${top}H${right - 3 * s}v${s}h${s}v${s}h${s}v${s}h${s}V${bottom - 3 * s}h${-s}v${s}h${-s}v${s}h${-s}v${s}H${left + 3 * s}v${-s}h${-s}v${-s}h${-s}v${-s}h${-s}V${top + 3 * s}h${s}v${-s}h${s}v${-s}h${s}Z`;
};

/** «بساط السماوة»: products in the frames of a rug laid on its side. */
export const SADU_COVER: CoverArt = {
  font: { file: "changa/full.ttf", name: "Changa800", kurdish: false },
  ink: CREAM,
  quiet: GOLD,
  scene: (photos) =>
    ground("#d9bd8c") +
    // The fringe hangs down in its own drawing: turned, it hangs off both ends.
    `<g transform="translate(${END + 2} 0) rotate(90)">${tiled(FRINGE, "ends", { left: 0, top: 0, width: COVER.height, height: 42 }, 1.4)}</g><g transform="translate(${COVER.width - END - 2} ${COVER.height}) rotate(-90)">${tiled(FRINGE, "far", { left: 0, top: 0, width: COVER.height, height: 42 }, 1.4)}</g>` +
    ground(RED, RUG) +
    tiled(DIAMONDS, "diamonds", { ...RUG, height: DIAMONDS[1] * across(DIAMONDS) }, across(DIAMONDS)) +
    tiled(CAMELS, "camels", { ...RUG, top: COVER.height - CAMELS[1] * across(CAMELS) - 12, height: CAMELS[1] * across(CAMELS) }, across(CAMELS)) +
    ground(CREAM, { ...RUG, top: COVER.height - 12, height: 12 }) +
    photos
      .map((href, i) => {
        const box = FRAMES[photos.length][i];
        return `<path d="${stepped(box)}" fill="${CREAM}"/>${photoIn(href, `p${i}`, inside(box, 9), `<path d="${stepped(inside(box, 9))}"/>`)}`;
      })
      .join(""),
  words: (photos) => (photos === 0 ? { left: 140, top: 110, width: 920, height: 400 } : photos === 1 ? { left: 610, top: 110, width: 510, height: 400 } : photos === 2 ? { left: 690, top: 110, width: 430, height: 400 } : { left: 722, top: 110, width: 404, height: 400 }),
};
