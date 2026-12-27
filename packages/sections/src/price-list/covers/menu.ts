import { COVER, ground, photoInRect, WHOLE, type CoverArt, type CoverBox } from "../cover-art";

/** «المنيو»: photos down one side, the name on the card. */
export const MENU_COVER: CoverArt = {
  font: { file: "ruqaa/full.ttf", name: "Aref Ruqaa Bold", kurdish: true },
  ink: "#6a2a35",
  quiet: "#7a5c4d",
  scene: (photos) => {
    const rooms: CoverBox[] =
      photos.length < 3
        ? photos.map((_, i) => ({ left: 0, top: i * 318, width: 500, height: photos.length === 1 ? COVER.height : 312 }))
        : [{ left: 0, top: 0, width: 344, height: COVER.height }, ...[0, 318].map((top) => ({ left: 350, top, width: 220, height: 312 }))];
    const strip = photos.length === 0 ? 0 : photos.length < 3 ? 500 : 570;
    const edge = { left: strip + 26, top: 26, width: COVER.width - strip - 52, height: COVER.height - 52 };
    return (
      ground("#f7f0e3") +
      ground("#1f120d", { left: 0, top: 0, width: strip, height: COVER.height }) +
      photos.map((href, i) => photoInRect(href, `p${i}`, rooms[i])).join("") +
      `<rect x="${edge.left}" y="${edge.top}" width="${edge.width}" height="${edge.height}" fill="none" stroke="#cdb79c" stroke-width="3"/>`
    );
  },
  words: (photos) => (photos === 0 ? WHOLE : photos < 3 ? { left: 570, top: 80, width: 560, height: 470 } : { left: 636, top: 80, width: 498, height: 470 }),
};
