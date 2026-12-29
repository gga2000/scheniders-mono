// =====================================================================
// The picture a basket's link shows in the chat: how it is laid out
// =====================================================================
// The products' own photos side by side, the first on the right, and what the
// basket comes to on the shop's button colour at the bottom (a plus on a
// basket still open for others to add to). WhatsApp shows it whole (1200x630)
// or, for a short message, only its middle square: the badge stands in the
// middle of the bottom edge, inside both.
//
// Drawn by basket-picture-render.ts. No font is loaded: the letters are
// outlines (basket-picture-letters.ts).
// =====================================================================

import { formatIqdNumber, type LocaleCode } from "@scheniders/shared";
import { PICTURE_LETTERS } from "./basket-picture-letters";

export const PICTURE_WIDTH = 1200;
export const PICTURE_HEIGHT = 630;
export const PICTURE_GAP = 8;
/** Photos at most; the last one of more counts the rest. */
export const PHOTOS_SHOWN = 4;

/** `#rrggbb` each: they go into the drawing's markup. */
export interface PictureColours {
  surface: string;
  ink: string;
  primary: string;
  onPrimary: string;
}

/** What to pay, a plus for a basket others add to, or nothing (paid, sold out). */
export type PictureBadge = { total: number } | "plus" | null;

export interface Tile {
  left: number;
  width: number;
}

/** Equal columns, the first product on the right as Arabic is read. */
export function photoTiles(count: number): Tile[] {
  const width = (PICTURE_WIDTH - PICTURE_GAP * (count - 1)) / count;
  return Array.from({ length: count }, (_, i) => {
    const left = Math.round(PICTURE_WIDTH - (i + 1) * width - i * PICTURE_GAP);
    // To the picture's own edge, whatever the rounding.
    const right = Math.round(PICTURE_WIDTH - i * (width + PICTURE_GAP));
    return { left, width: right - left };
  });
}

const letters = (text: string) => [...text].map((c) => PICTURE_LETTERS[c]).filter((l) => l !== undefined);
const widthOf = (text: string, size: number) => letters(text).reduce((sum, l) => sum + (l.w * size) / 1000, 0);

/** `text` standing on `y`, its first letter's left edge at `x`. */
function write(text: string, size: number, x: number, y: number): string {
  let at = x;
  return letters(text)
    .map((letter) => {
      const path = `<path transform="translate(${at.toFixed(1)} ${y}) scale(${size / 1000})" d="${letter.d}"/>`;
      at += (letter.w * size) / 1000;
      return path;
    })
    .join("");
}

/** The ring in the page's colour that lifts the badge off any photo. */
const RING = 10;
const PILL = { height: 132, up: 34, pad: 52, number: 88, currency: 52, space: 18 } as const;

function totalPill(total: number, locale: LocaleCode, colours: PictureColours): string {
  const number = formatIqdNumber(total);
  // Drawn letter by letter from the left, so «د.ع» is spelled backwards.
  const english = locale === "en";
  const currency = english ? "IQD" : "ع.د";
  const numberWidth = widthOf(number, PILL.number);
  const currencyWidth = widthOf(currency, PILL.currency);
  const width = Math.round(numberWidth + PILL.space + currencyWidth + PILL.pad * 2);
  const x = Math.round((PICTURE_WIDTH - width) / 2);
  const y = PICTURE_HEIGHT - PILL.up - PILL.height;
  const line = y + PILL.height / 2 + 31;
  const start = x + PILL.pad;
  const numberAt = english ? start : start + currencyWidth + PILL.space;
  const currencyAt = english ? start + numberWidth + PILL.space : start;
  return (
    `<rect x="${x - RING}" y="${y - RING}" width="${width + RING * 2}" height="${PILL.height + RING * 2}" rx="${PILL.height / 2 + RING}" fill="${colours.surface}"/>` +
    `<rect x="${x}" y="${y}" width="${width}" height="${PILL.height}" rx="${PILL.height / 2}" fill="${colours.primary}"/>` +
    `<g fill="${colours.onPrimary}">${write(currency, PILL.currency, currencyAt, line)}${write(number, PILL.number, numberAt, line)}</g>`
  );
}

/** «Add yours»: said without a word, so it reads in every chat. */
function plus({ surface, primary, onPrimary }: PictureColours): string {
  const [x, y, r] = [PICTURE_WIDTH / 2, PICTURE_HEIGHT - 105, 75];
  return (
    `<circle cx="${x}" cy="${y}" r="${r + RING}" fill="${surface}"/><circle cx="${x}" cy="${y}" r="${r}" fill="${primary}"/>` +
    `<path d="M${x - 34} ${y}h68M${x} ${y - 34}v68" stroke="${onPrimary}" stroke-width="15" stroke-linecap="round"/>`
  );
}

/** «+4» over the last photo: it and the products it stands for. */
function restCount(rest: number, tile: Tile, { ink, surface }: PictureColours): string {
  const size = 118;
  const text = `+${rest}`;
  return (
    `<rect x="${tile.left}" y="0" width="${tile.width}" height="${PICTURE_HEIGHT}" fill="${ink}" fill-opacity="0.62"/>` +
    `<g fill="${surface}">${write(text, size, tile.left + (tile.width - widthOf(text, size)) / 2, PICTURE_HEIGHT / 2)}</g>`
  );
}

/** Everything drawn over the photos, as an SVG document. */
export function pictureOverlay({ tiles, products, badge, locale, colours }: {
  tiles: readonly Tile[];
  /** Products in the basket, pictured or not. */
  products: number;
  badge: PictureBadge;
  locale: LocaleCode;
  colours: PictureColours;
}): string {
  const last = tiles.length === PHOTOS_SHOWN && products > PHOTOS_SHOWN ? tiles.at(-1) : undefined;
  const drawn = [
    last ? restCount(products - PHOTOS_SHOWN + 1, last, colours) : "",
    badge === "plus" ? plus(colours) : badge ? totalPill(badge.total, locale, colours) : "",
  ];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PICTURE_WIDTH}" height="${PICTURE_HEIGHT}">${drawn.join("")}</svg>`;
}
