import type { Drawing } from "./svg";

// What the pictures a chat shows under a list's link are drawn with
// (./covers, one per look).

/** 1.91:1, the shape Facebook and WhatsApp show whole. */
export const COVER = { width: 1200, height: 630 } as const;

export interface CoverBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface CoverFont {
  /** A file in ./fonts that holds Arabic and Latin letters in one weight, and the face's name inside it. */
  file: string;
  name: string;
  /** Whether it has the letters only Kurdish uses (ڕ ڵ ۆ ێ ە). */
  kurdish: boolean;
  /** Its letters are smaller or larger in their line than most: their size, times this. */
  scale?: number;
  /** The height of a line, of the face's own. */
  leading?: number;
}

export interface CoverArt {
  font: CoverFont;
  /** The shop's name, and the line under it. */
  ink: string;
  quiet: string;
  /** Everything but the words. A photo is an address an SVG image can hold. */
  scene: (photos: readonly string[]) => string;
  /** The words' room beside so many photos. */
  words: (photos: number) => CoverBox;
}

/** Room for the words of a cover without photos. */
export const WHOLE: CoverBox = { left: 120, top: 90, width: 960, height: 450 };

export const ground = (fill: string, { left, top, width, height }: CoverBox = { left: 0, top: 0, ...COVER }): string =>
  `<rect x="${left}" y="${top}" width="${width}" height="${height}" fill="${fill}"/>`;

export const inside = (box: CoverBox, by: number): CoverBox => ({ left: box.left + by, top: box.top + by, width: box.width - by * 2, height: box.height - by * 2 });

/** The box this wide and high around a point. */
export const around = (x: number, y: number, width: number, height = width): CoverBox => ({ left: x - width / 2, top: y - height / 2, width, height });

/** A photo that fills `shape`, cut by it. */
export const photoIn = (href: string, id: string, { left, top, width, height }: CoverBox, shape: string): string =>
  `<clipPath id="${id}">${shape}</clipPath><image href="${href}" x="${left}" y="${top}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})"/>`;

export const photoInRect = (href: string, id: string, box: CoverBox): string => photoIn(href, id, box, ground("#fff", box));

export const photoInCircle = (href: string, id: string, x: number, y: number, size: number): string =>
  photoIn(href, id, around(x, y, size), `<circle cx="${x}" cy="${y}" r="${size / 2}"/>`);

/** A look's own drawing, stretched over a box. */
export const drawn = ([width, height, art]: Drawing, box: CoverBox): string =>
  `<svg x="${box.left}" y="${box.top}" width="${box.width}" height="${box.height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">${art}</svg>`;

/** A look's own drawing over and over inside a box, from its corner. */
export const tiled = ([width, height, art]: Drawing, id: string, box: CoverBox, scale = 1): string =>
  `<pattern id="${id}" width="${width}" height="${height}" patternUnits="userSpaceOnUse" patternTransform="translate(${box.left} ${box.top}) scale(${scale})">${art}</pattern>${ground(`url(#${id})`, box)}`;

export const turned = (degrees: number, { left, top, width, height }: CoverBox, art: string): string =>
  `<g transform="rotate(${degrees} ${left + width / 2} ${top + height / 2})">${art}</g>`;
