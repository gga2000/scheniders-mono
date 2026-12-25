import type { CSSProperties } from "react";
import type { PriceListEntry, PriceListLook } from "@scheniders/shared";
import type { PriceListShop } from "./parts";

/** The looks that are a style alone: one page and one picture (list-page.tsx, list-picture.tsx), dressed by ./looks. */
export type StyledLook = Exclude<PriceListLook, "shanasheel" | "menu" | "poster">;

type NameRoom = [size: number, width: number, onTwoLines?: number, besideLogo?: number];

export interface Arrangement {
  /** The shop's name: its largest size, the width its lines have, its largest size on two lines where that is smaller, and the width left beside a logo where that is less. */
  shop: { phone: NameRoom; picture: NameRoom };
  /** How wide a letter of the name's face runs, in ems: Arabic, then Latin. */
  letter: [arabic: number, latin: number];
  /** How many colours or shapes its products take turns in. */
  tones: number;
  /** Products beside each other on a phone. */
  across: 1 | 2;
  /** Where its picture sets a number of products in other rows than most looks do. */
  rows?: Record<number, number[]>;
}

export const ARRANGEMENTS: Record<StyledLook, Arrangement> = {
  hills: { shop: { phone: [68, 244], picture: [150, 540, 118] }, letter: [0.5, 0.6], tones: 1, across: 2, rows: { 3: [3] } },
  kashi: { shop: { phone: [100, 310], picture: [140, 640, 78, 528] }, letter: [0.42, 0.62], tones: 1, across: 1, rows: { 2: [1, 1], 3: [1, 1, 1], 4: [1, 1, 1, 1], 5: [2, 1, 2], 6: [2, 2, 2], 7: [2, 2, 1, 2], 8: [2, 2, 2, 2] } },
  stamps: { shop: { phone: [66, 212], picture: [150, 436, 82] }, letter: [0.44, 0.56], tones: 5, across: 2, rows: { 3: [3] } },
  magazine: { shop: { phone: [150, 350], picture: [330, 992, 150] }, letter: [0.62, 0.66], tones: 1, across: 2, rows: { 2: [2], 3: [3], 4: [4], 5: [5], 6: [6], 7: [7], 8: [8] } },
  bow: { shop: { phone: [58, 330], picture: [112, 565, 62] }, letter: [0.7, 0.74], tones: 1, across: 2, rows: { 3: [3] } },
  led: { shop: { phone: [92, 350], picture: [190, 740, 104] }, letter: [0.42, 0.4], tones: 1, across: 1, rows: { 2: [1, 1], 3: [1, 1, 1], 4: [1, 1, 1, 1], 5: [1, 1, 1, 1, 1], 6: [1, 1, 1, 1, 1, 1], 7: [1, 1, 1, 1, 1, 1, 1], 8: [1, 1, 1, 1, 1, 1, 1, 1] } },
  sadu: { shop: { phone: [76, 340], picture: [130, 520, 68] }, letter: [0.56, 0.6], tones: 1, across: 1, rows: { 2: [1, 1], 3: [1, 1, 1], 4: [1, 1, 1, 1], 5: [1, 2, 2], 6: [2, 2, 2], 7: [1, 2, 2, 2], 8: [2, 2, 2, 2] } },
  daftar: { shop: { phone: [36, 250, 24], picture: [92, 560, 46] }, letter: [0.52, 0.62], tones: 1, across: 1, rows: { 2: [1, 1], 3: [1, 1, 1], 4: [1, 1, 1, 1], 5: [1, 2, 2], 6: [2, 2, 2], 7: [1, 2, 2, 2], 8: [2, 2, 2, 2] } },
  velvet: { shop: { phone: [66, 330], picture: [124, 720, 64] }, letter: [0.52, 0.58], tones: 1, across: 2, rows: { 3: [3] } },
  sufra: { shop: { phone: [72, 330], picture: [140, 520, 76] }, letter: [0.46, 0.56], tones: 1, across: 2, rows: { 3: [3] } },
  nights: { shop: { phone: [64, 330], picture: [116, 500, 60] }, letter: [0.44, 0.53], tones: 1, across: 2, rows: { 3: [3] } },
  brand: { shop: { phone: [56, 288, 46, 172], picture: [108, 520, 64] }, letter: [0.6, 0.62], tones: 4, across: 1, rows: { 2: [1, 1], 3: [1, 1, 1], 4: [1, 1, 1, 1], 5: [1, 2, 2], 6: [2, 2, 2], 7: [1, 2, 2, 2], 8: [2, 2, 2, 2] } },
  gallery: { shop: { phone: [76, 330, 62], picture: [140, 700, 84, 590] }, letter: [0.4, 0.46], tones: 5, across: 2, rows: { 3: [3] } },
};

const isLatin = (name: string): boolean => /[a-z]/i.test(name) && !/[\u0600-\u06ff]/.test(name);

/** How long the longer line of a name is once it is broken between the two words that leave its lines most even. */
function onTwo(name: string): number {
  const words = name.split(/\s+/);
  const length = (from: number, to?: number) => words.slice(from, to).join(" ").length;
  return Math.min(...words.map((_, cut) => Math.max(length(0, cut), length(cut))));
}

/** The shop's name as large as fits, on two lines at most and never a word cut in two. */
export function shopName({ name, logo }: PriceListShop, [largest, width, onTwoLines = largest, besideLogo = width]: NameRoom, letter: Arrangement["letter"]): { "data-name": "latin" | "arabic"; style: CSSProperties } {
  const latin = isLatin(name);
  const fits = (letters: number) => (logo ? besideLogo : width) / (Math.max(1, letters) * letter[latin ? 1 : 0]);
  const size = Math.max(Math.min(largest, fits(name.length)), Math.min(onTwoLines, fits(onTwo(name))));
  return { "data-name": latin ? "latin" : "arabic", style: { "--pl-shop": `${Math.floor(size)}px` } as CSSProperties };
}

/** How many digits wide a price is written: a comma is half of one, «من» one and a half. */
export function priceDigits({ price, from }: Pick<PriceListEntry, "price" | "from">): number {
  const digits = String(price).length;
  return digits + Math.floor((digits - 1) / 3) / 2 + (from ? 1.5 : 0);
}

/** Products in each row of a picture, by how many it holds. */
const PICTURE_ROWS: Record<number, number[]> = { 1: [1], 2: [2], 3: [1, 2], 4: [2, 2], 5: [2, 3], 6: [3, 3], 7: [4, 3], 8: [4, 4] };

function rowsOf<T>(items: readonly T[], sizes: readonly number[]): T[][] {
  let from = 0;
  return sizes.map((size) => items.slice(from, (from += size)));
}

export const pictureRows = <T,>(items: readonly T[], look: StyledLook): T[][] =>
  rowsOf(items, ARRANGEMENTS[look].rows?.[items.length] ?? PICTURE_ROWS[items.length] ?? []);

export const phoneRows = <T,>(items: readonly T[], across: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / across) }, (_, i) => items.slice(i * across, (i + 1) * across));
