// =====================================================================
// Drawing the made share picture (server-only half of made-share-picture.ts)
// =====================================================================

import path from "node:path";
import sharp, { type OverlayOptions } from "sharp";
import type { MadePicture } from "./made-share-picture";
import { lightJpeg, readUpload } from "./share-picture-render";

/** 1.91:1, the shape Facebook and WhatsApp show whole. */
const WIDTH = 1200;
const HEIGHT = 630;
const PHOTO_WIDTH = 630;
const MARGIN = 64;
/** Name sizes in pixels, largest first; the first that fits is used. */
const NAME_SIZES = [116, 96, 80, 66, 54, 44, 36] as const;

/** One file with Arabic, Kurdish and Latin letters: the server has no fonts
 *  of its own. Listed in next.config.ts so the deploy carries it. */
const fontFile = (): string => path.join(process.cwd(), "app/fonts/ibm-plex-sans-arabic/full-700.ttf");

const escapeMarkup = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The name as a picture that fits `box`. */
export async function drawName(name: string, ink: string, box: { width: number; height: number }): Promise<Buffer> {
  let drawn: Buffer = Buffer.alloc(0);
  for (const size of NAME_SIZES) {
    const { data, info } = await sharp({
      text: {
        text: `<span foreground="${ink}" line_height="0.85">${escapeMarkup(name)}</span>`,
        font: `IBM Plex Sans Arabic Bold ${size}`,
        fontfile: fontFile(),
        width: box.width,
        align: "centre",
        dpi: 72, // one point is one pixel
        rgba: true,
      },
    })
      .png()
      .toBuffer({ resolveWithObject: true });
    drawn = data;
    if (info.width <= box.width && info.height <= box.height) return drawn;
  }
  // One endless word: shrunk to the box rather than cut.
  return sharp(drawn).resize({ ...box, fit: "inside", withoutEnlargement: true }).png().toBuffer();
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
    const name = await drawName(made.name, made.ink, { width: side - MARGIN * 2, height: HEIGHT - MARGIN * 2 });
    const { width, height } = await sharp(name).metadata();
    layers.push({ input: name, left: Math.round((side - width) / 2), top: Math.round((HEIGHT - height) / 2) });
  }
  const card = await sharp({ create: { width: WIDTH, height: HEIGHT, channels: 3, background: made.ground } })
    .composite(layers)
    .png()
    .toBuffer();
  return lightJpeg(card);
}
