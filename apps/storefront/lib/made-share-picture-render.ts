// =====================================================================
// Drawing the made share picture (server-only half of made-share-picture.ts)
// =====================================================================

import path from "node:path";
import sharp, { type OverlayOptions } from "sharp";
import type { MadePicture } from "./made-share-picture";
import { drawLetters, type Letters } from "./picture-text";
import { lightJpeg, readUpload } from "./share-picture-render";

/** 1.91:1, the shape Facebook and WhatsApp show whole. */
const WIDTH = 1200;
const HEIGHT = 630;
const PHOTO_WIDTH = 630;
const MARGIN = 64;
/** Name sizes in pixels, largest first; the first that fits is used. */
const NAME_SIZES = [116, 96, 80, 66, 54, 44, 36] as const;

/** One file with Arabic, Kurdish and Latin letters. Listed in next.config.ts so the deploy carries it. */
const nameFont = () => ({ file: path.join(process.cwd(), "app/fonts/ibm-plex-sans-arabic/full-700.ttf"), name: "IBM Plex Sans Arabic Bold" });

/** A shop's name, as large as its room lets it be. */
export function drawName(text: string, ink: string, box: { width: number; height: number }): Promise<Letters> {
  return drawLetters({ text, ink, font: nameFont(), box, sizes: NAME_SIZES, lineHeight: 0.85 });
}

export async function drawMadePicture(made: MadePicture): Promise<Buffer> {
  const photo = made.photo
    ? await sharp(await readUpload(made.photo))
        .rotate()
        .resize(PHOTO_WIDTH, HEIGHT, { fit: "cover" })
        .flatten({ background: "#ffffff" })
        .png()
        .toBuffer()
    : null;
  const side = photo ? WIDTH - PHOTO_WIDTH : WIDTH;
  const layers: OverlayOptions[] = photo ? [{ input: photo, left: side, top: 0 }] : [];
  if (made.name) {
    const { data, width, height } = await drawName(made.name, made.ink, { width: side - MARGIN * 2, height: HEIGHT - MARGIN * 2 });
    layers.push({ input: data, left: Math.round((side - width) / 2), top: Math.round((HEIGHT - height) / 2) });
  }
  const card = await sharp({ create: { width: WIDTH, height: HEIGHT, channels: 3, background: made.ground } })
    .composite(layers)
    .png()
    .toBuffer();
  return lightJpeg(card);
}
