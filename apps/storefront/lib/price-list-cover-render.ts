// =====================================================================
// Drawing a price list's cover (server-only half of price-list-cover.ts)
// =====================================================================

import path from "node:path";
import sharp from "sharp";
import { COVER, coverArt, type CoverFont } from "@scheniders/sections/price-list/cover";
import { drawLetters, plainFont, type Lettering } from "./picture-text";
import type { PriceListCover } from "./price-list-cover";
import { lightJpeg, readUpload } from "./share-picture-render";

const NAME_SIZES = [168, 148, 128, 112, 96, 84, 72, 60, 50, 42, 36] as const;
const LINE_SIZES = [70, 60, 50, 42] as const;
const LINE_ROOM = 96;
/** Between the name and the line under it. */
const GAP = 40;
const LINE_HEIGHT = 0.78;
/** The longest side a photo is drawn at on a cover. */
const PHOTO = 640;

/** The letters only Kurdish uses. A face without them would leave holes in the name. */
const KURDISH_LETTERS = /[ڕڵۆێە]/;

/** Text in a look's own face, or in the store's where the look's lacks its letters. The files are listed in next.config.ts so the deploy carries them. */
function lettering(text: string, sizes: readonly number[], { file, name, kurdish, scale = 1, leading = LINE_HEIGHT }: CoverFont): Pick<Lettering, "text" | "font" | "sizes" | "lineHeight"> {
  if (!kurdish && KURDISH_LETTERS.test(text)) return { text, sizes, font: plainFont(), lineHeight: LINE_HEIGHT };
  return { text, sizes: sizes.map((size) => Math.round(size * scale)), font: { file: path.join(process.cwd(), "../../packages/sections/src/price-list/fonts", file), name }, lineHeight: leading };
}

/** An upload as an address the drawing can hold, or null when it can't be read as a photo. */
async function photoHref(url: string): Promise<string | null> {
  try {
    const photo = await sharp(await readUpload(url))
      .rotate()
      .resize(PHOTO, PHOTO, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 90 })
      .toBuffer();
    return `data:image/jpeg;base64,${photo.toString("base64")}`;
  } catch (error) {
    console.error("[share-picture] a price list's photo is left out:", error);
    return null;
  }
}

/** The cover, and whether every photo is on it: one that is short a photo is not to be kept. */
export async function drawPriceListCover({ look, name, line, photos, colour }: PriceListCover): Promise<{ jpeg: Buffer; whole: boolean }> {
  const hrefs = (await Promise.all(photos.map(photoHref))).flatMap((href) => href ?? []);
  const { font, ink, quiet, scene, words } = coverArt(look, colour);
  const box = words(hrefs.length);
  const lines = await Promise.all(
    [
      { ...lettering(name, NAME_SIZES, font), ink, height: box.height - GAP - LINE_ROOM },
      { ...lettering(line, LINE_SIZES, font), ink: quiet, height: LINE_ROOM },
    ]
      .filter(({ text }) => text) // a name of emoji alone has nothing to letter
      .map(({ height, ...letters }) => drawLetters({ ...letters, box: { width: box.width, height } })),
  );
  let top = box.top + Math.round((box.height - lines.reduce((sum, { height }) => sum + height, GAP * (lines.length - 1))) / 2);
  const layers = lines.map(({ data, width, height }) => {
    const layer = { input: data, left: box.left + Math.round((box.width - width) / 2), top };
    top += height + GAP;
    return layer;
  });
  const drawing = `<svg xmlns="http://www.w3.org/2000/svg" width="${COVER.width}" height="${COVER.height}">${scene(hrefs)}</svg>`;
  const card = await sharp(Buffer.from(drawing)).composite(layers).png().toBuffer();
  return { jpeg: await lightJpeg(card), whole: hrefs.length === photos.length };
}
