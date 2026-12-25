// =====================================================================
// Lettering for the pictures the store draws (server-only: sharp)
// =====================================================================

import path from "node:path";
import sharp from "sharp";

/** A face by its file (the server has no fonts of its own) and its name inside it. */
export interface PictureFont {
  file: string;
  name: string;
}

/** The store's own face: one file with Arabic, Kurdish and Latin letters. Listed in next.config.ts so the deploy carries it. */
export const plainFont = (): PictureFont => ({ file: path.join(process.cwd(), "app/fonts/ibm-plex-sans-arabic/full-700.ttf"), name: "IBM Plex Sans Arabic Bold" });

export interface Lettering {
  text: string;
  /** `#rrggbb` */
  ink: string;
  font: PictureFont;
  /** The room it has. */
  box: { width: number; height: number };
  /** In pixels, largest first; the first that fits is used. */
  sizes: readonly number[];
  /** Of the face's own line height. */
  lineHeight: number;
}

/** Letters as a picture, and its size. */
export interface Letters {
  data: Buffer;
  width: number;
  height: number;
}

const escapeMarkup = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Text centred in as many lines as it needs, as large as its room lets it be. */
export async function drawLetters({ text, ink, font, box, sizes, lineHeight }: Lettering): Promise<Letters> {
  let drawn: Letters = { data: Buffer.alloc(0), width: 0, height: 0 };
  for (const size of sizes) {
    const { data, info } = await sharp({
      text: {
        text: `<span foreground="${ink}" line_height="${lineHeight}">${escapeMarkup(text)}</span>`,
        font: `${font.name} ${size}`,
        fontfile: font.file,
        width: box.width,
        align: "centre",
        dpi: 72, // one point is one pixel
        rgba: true,
      },
    })
      .png()
      .toBuffer({ resolveWithObject: true });
    drawn = { data, width: info.width, height: info.height };
    if (info.width <= box.width && info.height <= box.height) return drawn;
  }
  // One endless word: shrunk to the box rather than cut.
  const { data, info } = await sharp(drawn.data)
    .resize({ ...box, fit: "inside", withoutEnlargement: true })
    .png()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
