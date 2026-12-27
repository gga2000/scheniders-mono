import { COVER, drawn, inside, ground, photoIn, type CoverArt, type CoverBox } from "../cover-art";
import { GOLD, GREEN, RAYS } from "../looks/velvet";

/** The stones on the tray: how large, and their corners. */
const STONES: Record<number, { size: number; at: Array<[left: number, top: number]> }> = {
  1: { size: 460, at: [[92, 85]] },
  2: { size: 296, at: [[70, 74], [338, 260]] },
  3: { size: 246, at: [[62, 62], [326, 62], [194, 322]] },
};

/** A box with its corners cut by `cut`: the outline of a stone, or of the tray. */
const cut = ({ left, top, width, height }: CoverBox, by: number): string => {
  const [right, bottom] = [left + width, top + height];
  return `M${left + by} ${top}H${right - by}L${right} ${top + by}V${bottom - by}L${right - by} ${bottom}H${left + by}L${left} ${bottom - by}V${top + by}Z`;
};

const words = (photos: number): CoverBox =>
  photos === 0 ? { left: 140, top: 200, width: 920, height: 360 } : photos === 1 ? { left: 620, top: 200, width: 500, height: 360 } : { left: 672, top: 200, width: 460, height: 360 };

/** «المخمل»: products cut like stones on a jeweller's tray, half a sun of gold over the name. */
export const VELVET_COVER: CoverArt = {
  font: { file: "alyamama/full-300.ttf", name: "Alyamama300", kurdish: false, scale: 1.3, leading: 0.9 },
  ink: GOLD,
  quiet: "#f4ead4",
  scene: (photos) => {
    const { left, width } = words(photos.length);
    const tray = { left: 18, top: 18, width: COVER.width - 36, height: COVER.height - 36 };
    return (
      ground(GREEN) +
      `<path d="${cut(tray, 46)}${cut(inside(tray, 12), 41)}" fill="none" stroke="${GOLD}" stroke-width="2.5"/>` +
      drawn(RAYS, { left: left + width / 2 - 160, top: 30, width: 320, height: 152 }) +
      photos
        .map((href, i) => {
          const { size, at } = STONES[photos.length];
          const box = { left: at[i][0], top: at[i][1], width: size, height: size };
          const stone = inside(box, 14);
          return `<path d="${cut(box, size * 0.293)}" fill="none" stroke="${GOLD}" stroke-width="3"/>${photoIn(href, `p${i}`, stone, `<path d="${cut(stone, stone.width * 0.293)}"/>`)}`;
        })
        .join("")
    );
  },
  words,
};
