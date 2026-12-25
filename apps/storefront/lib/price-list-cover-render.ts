// =====================================================================
// Drawing a price list's cover (server-only half of price-list-cover.ts)
// =====================================================================

import path from "node:path";
import sharp from "sharp";
import { COVER, COVER_ART } from "@scheniders/sections/price-list/cover";
import { drawLetters } from "./picture-text";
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

/** A look's own lettering. Listed in next.config.ts so the deploy carries the files. */
const fontFile = (folder: string): string => path.join(process.cwd(), "../../packages/sections/src/price-list/fonts", folder, "full.ttf");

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
export async function drawPriceListCover({ look, name, line, photos }: PriceListCover): Promise<{ jpeg: Buffer; whole: boolean }> {
  const hrefs = (await Promise.all(photos.map(photoHref))).flatMap((href) => href ?? []);
  const { font, ink, quiet, scene, words } = COVER_ART[look];
  const box = words(hrefs.length);
  const face = { file: fontFile(font.folder), name: font.name };
  const lines = await Promise.all(
    [
      { text: name, ink, height: box.height - GAP - LINE_ROOM, sizes: NAME_SIZES },
      { text: line, ink: quiet, height: LINE_ROOM, sizes: LINE_SIZES },
    ]
      .filter(({ text }) => text) // a name of emoji alone has nothing to letter
      .map(({ height, ...lettering }) => drawLetters({ ...lettering, font: face, box: { width: box.width, height }, lineHeight: LINE_HEIGHT })),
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
