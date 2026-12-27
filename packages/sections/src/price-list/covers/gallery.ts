import { COVER, drawn, ground, inside, photoInRect, type CoverArt, type CoverBox } from "../cover-art";
import { BENCH, INK, SHADE, WALL } from "../looks/gallery";

const OAK = "#b98650";
const FLOOR = 552;

/** The works on the wall: each its frame and the wood it is made of. */
const HUNG: Record<number, Array<[box: CoverBox, wood: string]>> = {
  1: [[{ left: 92, top: 64, width: 400, height: 424 }, INK]],
  2: [[{ left: 64, top: 72, width: 280, height: 350 }, INK], [{ left: 384, top: 132, width: 270, height: 270 }, OAK]],
  3: [[{ left: 54, top: 58, width: 268, height: 336 }, INK], [{ left: 358, top: 58, width: 206, height: 206 }, OAK], [{ left: 358, top: 300, width: 268, height: 214 }, "#c6a04f"]],
};

const words = (photos: number): CoverBox => (photos === 0 ? { left: 120, top: 50, width: 960, height: 370 } : photos === 1 ? { left: 570, top: 50, width: 560, height: 370 } : { left: 690, top: 50, width: 450, height: 370 });

/** «المعرض»: products framed on a white wall, a bench in front of the name. */
export const GALLERY_COVER: CoverArt = {
  font: { file: "mirza/full.ttf", name: "Mirza", kurdish: true, scale: 1.3, leading: 0.94 },
  ink: INK,
  quiet: "#7c766a",
  scene: (photos) => {
    const { left, width } = words(photos.length);
    return (
      ground(WALL) +
      ground("#cda273", { left: 0, top: FLOOR, width: COVER.width, height: COVER.height - FLOOR }) +
      ground("#fffefb", { left: 0, top: FLOOR - 16, width: COVER.width, height: 16 }) +
      ground(SHADE, { left: 0, top: FLOOR - 18, width: COVER.width, height: 2 }) +
      drawn(BENCH, { left: left + width / 2 - 200, top: FLOOR - 60, width: 400, height: 80 }) +
      photos
        .map((href, i) => {
          const [box, wood] = HUNG[photos.length][i];
          return ground(SHADE, { ...box, left: box.left + 9, top: box.top + 9 }) + ground(wood, box) + ground("#fffefb", inside(box, 10)) + photoInRect(href, `p${i}`, inside(box, 32));
        })
        .join("")
    );
  },
  words,
};
