// =====================================================================
// Drawing a basket's picture (server-only half of basket-picture.ts)
// =====================================================================

import sharp, { type OverlayOptions } from "sharp";
import type { LocaleCode } from "@scheniders/shared";
import { PICTURE_GAP, PICTURE_HEIGHT, PICTURE_WIDTH, photoTiles, pictureOverlay, type PictureBadge, type PictureColours, type Tile } from "./basket-picture";
import { drawName } from "./made-share-picture-render";
import { lightJpeg, readUpload } from "./share-picture-render";

export interface BasketPicture {
  /** Uploads in our storage, the first product's first; at most PHOTOS_SHOWN. */
  photos: readonly string[];
  /** Products in the basket, pictured or not. */
  products: number;
  badge: PictureBadge;
  locale: LocaleCode;
  colours: PictureColours;
  /** Drawn beside a single photo: the shop's logo (an upload of ours), else its name. */
  store: { name: string; logo: string | null };
}

/** A photo drawn beside the shop's own mark is square. */
const ALONE: Tile = { left: PICTURE_WIDTH - PICTURE_HEIGHT, width: PICTURE_HEIGHT };
const MARK = { side: 300, margin: 56, up: 50 } as const;

/** Between two steps of one drawing: quick to write, nothing lost. */
const STEP = { compressionLevel: 0 } as const;

async function photo(source: Uint8Array, { width }: Tile): Promise<Buffer> {
  return sharp(source)
    .rotate() // a phone photo's own orientation
    // A narrow column keeps what the eye goes to: the bottle, not the middle of the table.
    .resize({ width, height: PICTURE_HEIGHT, fit: "cover", position: width / PICTURE_HEIGHT < 0.8 ? sharp.strategy.attention : "centre" })
    .flatten({ background: "#ffffff" })
    .png(STEP)
    .toBuffer();
}

/** The shop's logo or name in the middle of the room the photo leaves, above the badge. */
async function shopMark(store: BasketPicture["store"], ink: string, logo: Uint8Array | null, room: number): Promise<OverlayOptions> {
  const mark = logo
    ? await sharp(logo).rotate().resize({ width: MARK.side, height: MARK.side, fit: "inside" }).png(STEP).toBuffer()
    : (await drawName(store.name, ink, { width: room - MARK.margin * 2, height: MARK.side })).data;
  const { width, height } = await sharp(mark).metadata();
  return { input: mark, left: Math.round((room - width) / 2), top: Math.round((PICTURE_HEIGHT - height) / 2) - MARK.up };
}

/** An upload's bytes, or null when it cannot be read today. */
const tryRead = (url: string): Promise<Uint8Array | null> =>
  readUpload(url).catch((error: unknown) => {
    console.warn("[basket-picture] drawing without", url, error);
    return null;
  });

/** The picture, and whether everything on it could be read: only a whole one may be kept. */
export async function drawBasketPicture({ photos, products, badge, locale, colours, store }: BasketPicture): Promise<{ jpeg: Buffer; whole: boolean }> {
  const read = await Promise.all(photos.map(tryRead));
  const found = read.filter((bytes) => bytes !== null);
  const tiles = found.length === 1 ? [ALONE] : photoTiles(found.length);
  const layers: OverlayOptions[] = await Promise.all(found.map(async (bytes, i) => ({ input: await photo(bytes, tiles[i]), left: tiles[i].left, top: 0 })));

  let whole = found.length === photos.length;
  if (found.length < 2) {
    const logo = store.logo ? await tryRead(store.logo) : null;
    whole &&= !store.logo || logo !== null;
    const room = found.length === 1 ? ALONE.left - PICTURE_GAP : PICTURE_WIDTH;
    if (logo || store.name) layers.push(await shopMark(store, colours.ink, logo, room));
  }

  const card = await sharp({ create: { width: PICTURE_WIDTH, height: PICTURE_HEIGHT, channels: 3, background: colours.surface } })
    .composite([...layers, { input: Buffer.from(pictureOverlay({ tiles, products, badge, locale, colours })), left: 0, top: 0 }])
    .png(STEP)
    .toBuffer();
  return { jpeg: await lightJpeg(card), whole };
}
