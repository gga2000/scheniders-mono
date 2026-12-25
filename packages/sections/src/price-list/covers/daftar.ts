import { COVER, ground, inside, photoInRect, tiled, turned, type CoverArt, type CoverBox } from "../cover-art";
import { COIL, INK } from "../looks/daftar";

/** How far the page reaches beside so many photos; the notebook's cover starts there. */
const PAGE: Record<number, number> = { 0: 90, 1: 560, 2: 640, 3: 700 };
const LINE = 48;

/** Where each photo is taped and how far it leans. */
const TAPED: Record<number, Array<[box: CoverBox, lean: number]>> = {
  1: [[{ left: 62, top: 78, width: 426, height: 474 }, -3]],
  2: [[{ left: 34, top: 50, width: 292, height: 340 }, -5], [{ left: 298, top: 238, width: 292, height: 340 }, 4]],
  3: [[{ left: 32, top: 38, width: 268, height: 300 }, -5], [{ left: 372, top: 60, width: 268, height: 300 }, 4], [{ left: 198, top: 300, width: 268, height: 300 }, -2]],
};

const label = (photos: number): CoverBox => ({ left: PAGE[photos] + 66, top: 92, width: COVER.width - PAGE[photos] - 112, height: 446 });

const framed = (box: CoverBox, width: number, round: number): string =>
  `<rect x="${box.left}" y="${box.top}" width="${box.width}" height="${box.height}" rx="${round}" fill="none" stroke="${INK}" stroke-width="${width}"/>`;

/** «الدفتر»: the notebook lying open: photos taped to the page, the name on the label of its cover. */
export const DAFTAR_COVER: CoverArt = {
  font: { file: "playpen/full.ttf", name: "Playpen700", kurdish: true, leading: 0.88 },
  ink: INK,
  quiet: "#d42a2a",
  scene: (photos) => {
    const page = PAGE[photos.length];
    const paper = label(photos.length);
    return (
      ground("#fffefa") +
      Array.from({ length: Math.floor(COVER.height / LINE) }, (_, i) => ground("#bcd2ec", { left: 0, top: (i + 1) * LINE, width: page, height: 2.5 })).join("") +
      ground("#f3b62f", { left: page, top: 0, width: COVER.width - page, height: COVER.height }) +
      `<g transform="translate(${page + 34} 0) rotate(90)">${tiled(COIL, "coil", { left: 5, top: 0, width: COVER.height, height: COIL[1] * 1.5 }, 1.5)}</g>` +
      `<rect x="${paper.left}" y="${paper.top}" width="${paper.width}" height="${paper.height}" rx="18" fill="#fffefa"/>${framed(inside(paper, 3), 5, 16)}${framed(inside(paper, 16), 2.5, 8)}` +
      photos
        .map((href, i) => {
          const [box, lean] = TAPED[photos.length][i];
          const tape = { left: box.left + box.width / 2 - 56, top: box.top - 20, width: 112, height: 40 };
          return turned(lean, box, ground("#dbd6ca", { ...box, left: box.left + 4, top: box.top + 6 }) + ground("#fff", box) + photoInRect(href, `p${i}`, inside(box, 14)) + ground("#f7dc6f", tape));
        })
        .join("")
    );
  },
  words: (photos) => inside(label(photos), 34),
};
