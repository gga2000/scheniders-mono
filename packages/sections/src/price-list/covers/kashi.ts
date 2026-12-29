import { ground, inside, photoIn, tiled, type CoverArt, type CoverBox } from "../cover-art";
import { SHADE, starPoints, WALL } from "../looks/kashi";

const LINE = "#f8f3e4";
const DEEP = "#153f8c";
const HALF = 315;

/** Which tiles of the wall hold a photo, and how large the tiles are, by how many photos there are. */
const TILES: Record<number, { size: number; at: Array<[column: number, row: number]> }> = {
  1: { size: 2 * HALF, at: [[0, 0]] },
  2: { size: HALF, at: [[0, 0], [1, 1]] },
  3: { size: HALF, at: [[0, 0], [1, 0], [0, 1]] },
};

/** A panel whose corners bend in by `r`. */
const bent = ({ left, top, width, height }: CoverBox, r: number): string => {
  const [right, bottom] = [left + width, top + height];
  return `M${left + r} ${top}H${right - r}A${r} ${r} 0 0 0 ${right} ${top + r}V${bottom - r}A${r} ${r} 0 0 0 ${right - r} ${bottom}H${left + r}A${r} ${r} 0 0 0 ${left} ${bottom - r}V${top + r}A${r} ${r} 0 0 0 ${left + r} ${top}Z`;
};

const panel = (box: CoverBox): string =>
  ground(DEEP, box) + tiled(SHADE, "shade", box, 1.5) + `<rect x="${box.left}" y="${box.top}" width="${box.width}" height="${box.height}" fill="none" stroke="${LINE}" stroke-width="8"/><path d="${bent(inside(box, 26), 34)}" fill="none" stroke="#f0ae2b" stroke-width="4"/>`;

/** «الكاشي»: products in the stars of a tiled wall, the name on its blue panel. */
export const KASHI_COVER: CoverArt = {
  font: { file: "katibeh/full.ttf", name: "Katibeh", kurdish: true, scale: 1.35, leading: 1 },
  ink: LINE,
  quiet: "#f0ae2b",
  scene: (photos) => {
    if (photos.length === 0) return tiled(WALL, "wall", { left: -30, top: 0, width: 1260, height: 630 }, 1.05) + panel({ left: 180, top: 105, width: 840, height: 420 });
    const { size, at } = TILES[photos.length];
    return (
      tiled(WALL, "wall", { left: 0, top: 0, width: 2 * HALF, height: 2 * HALF }, size / 200) +
      photos
        .map((href, i) => {
          const box = { left: at[i][0] * size, top: at[i][1] * size, width: size, height: size };
          const star = (reach: number) => starPoints(size / 2, reach).map(([x, y]) => `${x + box.left} ${y + box.top}`).join(" ");
          return `${photoIn(href, `p${i}`, box, `<polygon points="${star(size / 2 - 3)}"/>`)}<polygon points="${star(size / 2 - 3)}" fill="none" stroke="${LINE}" stroke-width="8"/>`;
        })
        .join("") +
      panel({ left: 2 * HALF, top: 4, width: 566, height: 622 })
    );
  },
  words: (photos) => (photos === 0 ? { left: 250, top: 150, width: 700, height: 330 } : { left: 690, top: 80, width: 446, height: 470 }),
};
