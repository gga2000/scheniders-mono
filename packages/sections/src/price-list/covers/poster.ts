import { ground, photoInCircle, WHOLE, type CoverArt, type CoverBox } from "../cover-art";

type Tile = CoverBox & { fill: string; round: [x: number, y: number, size: number] };

const tilesOf = (photos: number): Tile[] =>
  photos === 1
    ? [{ left: 24, top: 24, width: 580, height: 582, fill: "#d91f36", round: [372, 354, 560] }]
    : [
        { left: 24, top: 24, width: 372, height: 582, fill: "#d91f36", round: [280, 370, 440] },
        { left: 412, top: 24, width: 290, height: photos === 2 ? 582 : 283, fill: "#1d1715", round: photos === 2 ? [616, 390, 360] : [611, 185, 270] },
        { left: 412, top: 323, width: 290, height: 283, fill: "#ffd29a", round: [611, 484, 270] },
      ];

/** «الملصق»: products on blocks of colour. */
export const POSTER_COVER: CoverArt = {
  font: { file: "baloo/full.ttf", name: "Baloo Bhaijaan 2 ExtraBold", kurdish: false },
  ink: "#1d1715",
  quiet: "#d91f36",
  scene: (photos) => {
    const tiles = tilesOf(photos.length);
    return (
      ground("#f5efe4") +
      photos
        .map((href, i) => {
          const { fill, round, ...tile } = tiles[i];
          const shape = `<rect x="${tile.left}" y="${tile.top}" width="${tile.width}" height="${tile.height}" rx="38"/>`;
          return `<clipPath id="t${i}">${shape}</clipPath><g clip-path="url(#t${i})">${ground(fill, tile)}${photoInCircle(href, `p${i}`, ...round)}</g>`;
        })
        .join("")
    );
  },
  words: (photos) => (photos === 0 ? WHOLE : photos === 1 ? { left: 650, top: 80, width: 500, height: 470 } : { left: 742, top: 80, width: 418, height: 470 }),
};
