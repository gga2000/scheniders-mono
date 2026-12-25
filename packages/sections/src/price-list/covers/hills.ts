import { ground, photoInCircle, type CoverArt } from "../cover-art";
import { levelLine } from "../svg";

type Point = [x: number, y: number];

/** Where the photos stand on the ridge, and how large they are, by how many there are. */
const PLACES: Record<number, { size: number; at: Point[] }> = {
  0: { size: 0, at: [[260, 520], [620, 430]] },
  1: { size: 440, at: [[310, 312]] },
  2: { size: 306, at: [[186, 392], [508, 222]] },
  3: { size: 234, at: [[136, 384], [372, 214], [604, 372]] },
};

/** «التلال»: products standing on a ridge, the sun going down behind it. */
export const HILLS_COVER: CoverArt = {
  font: { file: "baloo/full.ttf", name: "Baloo Bhaijaan 2 ExtraBold", kurdish: false },
  ink: "#fff",
  quiet: "#ffd29a",
  scene: (photos) => {
    const { size, at } = PLACES[photos.length];
    const ridge = levelLine([[-140, 500], ...at, [960, 540], [1330, 440]]);
    return (
      ground("#d91f36") +
      `<circle cx="1034" cy="520" r="96" fill="#ffd29a"/><path d="${ridge}V640H-140Z" fill="#1d1715"/><path d="${ridge}" fill="none" stroke="#fff" stroke-width="15"/>` +
      photos.map((href, i) => `<circle cx="${at[i][0]}" cy="${at[i][1]}" r="${size / 2 + 12}" fill="#fff"/>${photoInCircle(href, `p${i}`, ...at[i], size)}`).join("")
    );
  },
  words: (photos) => (photos === 0 ? { left: 120, top: 30, width: 960, height: 360 } : { left: photos === 1 ? 600 : 740, top: 30, width: photos === 1 ? 540 : 420, height: 380 }),
};
