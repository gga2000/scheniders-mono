import type { CSSProperties } from "react";
import type { PriceListEntry, PriceListLook } from "@scheniders/shared";
import type { PriceListShop } from "./parts";

/** The looks that are a style alone: one page and one picture (list-page.tsx, list-picture.tsx), dressed by ./looks. */
export type StyledLook = Exclude<PriceListLook, "shanasheel" | "menu" | "poster">;

type NameRoom = [size: number, width: number, onTwoLines?: number, besideLogo?: number];

export interface Arrangement {
  /** The shop's name: its largest size, the width its lines have, its largest size on two lines where that is smaller, and the width left beside a logo where that is less. */
  shop: { phone: NameRoom; picture: NameRoom };
  /** How wide a letter of the name's face runs at most, in ems (see `runs`): Arabic, then Latin. */
  letter: [arabic: number, latin: number];
  /** How many colours or shapes its products take turns in. */
  tones: number;
  /** Products beside each other on a phone. */
  across: 1 | 2;
  /** Where its picture sets a number of products in other rows than most looks do. */
  rows?: Record<number, number[]>;
}

export const ARRANGEMENTS: Record<StyledLook, Arrangement> = {
  hills: { shop: { phone: [68, 244, 58], picture: [150, 540, 118] }, letter: [0.51, 0.53], tones: 1, across: 2, rows: { 3: [3] } },
  kashi: { shop: { phone: [100, 310, 66], picture: [122, 640, 64, 528] }, letter: [0.42, 0.54], tones: 1, across: 1, rows: { 2: [1, 1], 3: [1, 1, 1], 4: [1, 1, 1, 1], 5: [2, 1, 2], 6: [2, 2, 2], 7: [2, 2, 1, 2], 8: [2, 2, 2, 2] } },
  stamps: { shop: { phone: [66, 200, 54], picture: [150, 436, 82] }, letter: [0.45, 0.5], tones: 5, across: 2, rows: { 3: [3] } },
  magazine: { shop: { phone: [150, 350, 96], picture: [230, 992, 120] }, letter: [0.56, 0.54], tones: 1, across: 2, rows: { 2: [2], 3: [3], 4: [4], 5: [5], 6: [6], 7: [7], 8: [8] } },
  bow: { shop: { phone: [58, 330, 46], picture: [112, 565, 62] }, letter: [0.79, 0.7], tones: 1, across: 2, rows: { 3: [3] } },
  led: { shop: { phone: [92, 350, 72], picture: [190, 740, 104] }, letter: [0.41, 0.39], tones: 1, across: 1, rows: { 2: [1, 1], 3: [1, 1, 1], 4: [1, 1, 1, 1], 5: [1, 1, 1, 1, 1], 6: [1, 1, 1, 1, 1, 1], 7: [1, 1, 1, 1, 1, 1, 1], 8: [1, 1, 1, 1, 1, 1, 1, 1] } },
  sadu: { shop: { phone: [76, 340, 56], picture: [130, 520, 68] }, letter: [0.59, 0.55], tones: 1, across: 1, rows: { 2: [1, 1], 3: [1, 1, 1], 4: [1, 1, 1, 1], 5: [1, 2, 2], 6: [2, 2, 2], 7: [1, 2, 2, 2], 8: [2, 2, 2, 2] } },
  daftar: { shop: { phone: [36, 250, 24], picture: [92, 560, 46] }, letter: [0.5, 0.64], tones: 1, across: 1, rows: { 2: [1, 1], 3: [1, 1, 1], 4: [1, 1, 1, 1], 5: [1, 2, 2], 6: [2, 2, 2], 7: [1, 2, 2, 2], 8: [2, 2, 2, 2] } },
  velvet: { shop: { phone: [66, 330, 54], picture: [124, 720, 64] }, letter: [0.49, 0.52], tones: 1, across: 2, rows: { 3: [3] } },
  sufra: { shop: { phone: [72, 330, 56], picture: [140, 520, 76] }, letter: [0.45, 0.5], tones: 1, across: 2, rows: { 3: [3] } },
  nights: { shop: { phone: [64, 330, 54], picture: [116, 500, 60] }, letter: [0.41, 0.63], tones: 1, across: 2, rows: { 3: [3] } },
  brand: { shop: { phone: [56, 288, 46, 172], picture: [108, 520, 64] }, letter: [0.64, 0.61], tones: 4, across: 1, rows: { 2: [1, 1], 3: [1, 1, 1], 4: [1, 1, 1, 1], 5: [1, 2, 2], 6: [2, 2, 2], 7: [1, 2, 2, 2], 8: [2, 2, 2, 2] } },
  gallery: { shop: { phone: [76, 330, 62], picture: [140, 700, 84, 590] }, letter: [0.42, 0.46], tones: 5, across: 2, rows: { 3: [3] } },
};

const isLatin = (name: string): boolean => /[a-z]/i.test(name) && !/[\u0600-\u06ff]/.test(name);

/** Letters that run narrower or wider than the rest, in letters: the first that fits counts. An Arabic letter that ends its word draws its tail out. */
const RUNS: Record<"arabic" | "latin", { odd: ReadonlyArray<readonly [letters: RegExp, run: number]>; rest: number }> = {
  arabic: {
    odd: [
      [/[اأإآ ]/y, 0.55],
      [/[ردذزژڕوؤۆ]/y, 1],
      [/[بپتثفڤقكگکنيىیێلڵسشصض](?=\s|$)/y, 1.8],
      [/[بپتثنيىیێئلڵ]/y, 0.72],
      [/[سشصضطظ]/y, 1.6],
    ],
    rest: 1.3,
  },
  latin: { odd: [[/[iIljtfr1'’.,!| ]/y, 0.62], [/[mwMW]/y, 1.66], [/[A-Z&]/y, 1.17]], rest: 1.05 },
};

/** How far a line runs, in letters of its face. */
function runs(line: string, alphabet: keyof typeof RUNS): number {
  const { odd, rest } = RUNS[alphabet];
  return Array.from(line, (_, at) => odd.find(([letters]) => ((letters.lastIndex = at), letters.test(line)))?.[1] ?? rest).reduce((sum, run) => sum + run, 0);
}

/** How far the longer line of a name runs once it is broken between the two words that leave its lines most even. */
function onTwo(name: string, alphabet: keyof typeof RUNS): number {
  const words = name.split(/\s+/);
  const line = (from: number, to?: number) => runs(words.slice(from, to).join(" "), alphabet);
  return Math.min(...words.map((_, cut) => Math.max(line(0, cut), line(cut))));
}

/** The shop's name as large as fits, never a word cut in two. It goes to a second line only for letters a quarter larger. */
export function shopName({ name, logo }: PriceListShop, [largest, width, onTwoLines = largest, besideLogo = width]: NameRoom, letter: Arrangement["letter"]): { "data-name": "latin" | "arabic"; "data-lines": 1 | 2; style: CSSProperties } {
  const alphabet = isLatin(name) ? "latin" : "arabic";
  const fits = (run: number) => (logo ? besideLogo : width) / (Math.max(1, run) * letter[alphabet === "latin" ? 1 : 0]);
  const oneLine = Math.min(largest, fits(runs(name.trim(), alphabet)));
  const twoLines = Math.min(onTwoLines, fits(onTwo(name.trim(), alphabet)));
  const lines = twoLines > oneLine * 1.25 ? 2 : 1;
  return {
    "data-name": alphabet,
    "data-lines": lines,
    style: { "--pl-shop": `${Math.floor(lines === 1 ? oneLine : twoLines)}px` } as CSSProperties,
  };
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
