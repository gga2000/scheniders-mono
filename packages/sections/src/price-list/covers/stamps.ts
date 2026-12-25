import { drawn, ground, inside, photoInRect, tiled, turned, WHOLE, type CoverArt, type CoverBox } from "../cover-art";
import { POSTMARK, STRIPES, WAVES } from "../looks/stamps";

const INKS = ["#d5402b", "#1c7a6c", "#274b9b"];

/** Where each stamp is stuck and how far it leans, by how many there are. */
const STUCK: Record<number, Array<[box: CoverBox, lean: number]>> = {
  1: [[{ left: 104, top: 74, width: 400, height: 480 }, -3]],
  2: [[{ left: 54, top: 132, width: 280, height: 360 }, -4], [{ left: 354, top: 116, width: 280, height: 360 }, 3]],
  3: [[{ left: 34, top: 86, width: 240, height: 320 }, -4], [{ left: 268, top: 196, width: 240, height: 320 }, 3], [{ left: 502, top: 78, width: 240, height: 320 }, -2]],
};

/** Stamp paper: teeth cut along each side, 20 apart. */
const paper = ({ left, top, width, height }: CoverBox): string => {
  const steps = (length: number) => Array.from({ length: length / 20 }, (_, i) => i * 20 + 10);
  const bites = [...steps(width).flatMap((x) => [[x, 0], [x, height]]), ...steps(height).flatMap((y) => [[0, y], [width, y]])];
  return drawn([width, height, `<path fill="#fffdf6" fill-rule="evenodd" d="M0 0H${width}V${height}H0Z${bites.map(([x, y]) => `M${x - 6} ${y}a6 6 0 1 0 12 0a6 6 0 1 0 -12 0Z`).join("")}"/>`], { left, top, width, height });
};

/** «الطوابع»: products as stamps on an airmail envelope. */
export const STAMPS_COVER: CoverArt = {
  font: { file: "lalezar/full.ttf", name: "Lalezar", kurdish: false },
  ink: "#274b9b",
  quiet: "#d5402b",
  scene: (photos) =>
    ground("#f8efdd") +
    [0, 594].map((top, i) => tiled(STRIPES, `edge${i}`, { left: 0, top, width: 1200, height: 36 }, 1.5)).join("") +
    photos
      .map((href, i) => {
        const [box, lean] = STUCK[photos.length][i];
        return turned(lean, box, paper(box) + ground(INKS[i], inside(box, 16)) + tiled(WAVES, `w${i}`, inside(box, 16), 1.6) + photoInRect(href, `p${i}`, inside(box, 30)));
      })
      .join("") +
    (photos.length ? turned(-9, { left: 580, top: 412, width: 264, height: 144 }, drawn(POSTMARK, { left: photos.length === 1 ? 420 : 580, top: 412, width: 264, height: 144 })) : ""),
  words: (photos) => (photos === 0 ? WHOLE : photos === 1 ? { left: 600, top: 70, width: 540, height: 400 } : photos === 2 ? { left: 690, top: 70, width: 460, height: 400 } : { left: 768, top: 70, width: 392, height: 400 }),
};
