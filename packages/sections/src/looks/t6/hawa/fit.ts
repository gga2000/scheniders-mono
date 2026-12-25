// Which wheel suits a rider, and which wheels a product comes in.

import type { Product } from "../../../types";

/** Wheel sizes in inches and the riders they suit, in centimetres: the
 *  guide bike shops everywhere go by. Neighbours overlap on purpose. */
const RIDERS: Record<string, readonly [from: number, to: number]> = {
  "12": [85, 102],
  "14": [95, 112],
  "16": [103, 124],
  "18": [112, 130],
  "20": [120, 138],
  "22": [128, 145],
  "24": [135, 153],
  "26": [150, 172],
  "27.5": [163, 184],
  "28": [163, 188],
  "29": [172, 205],
};

/** The one size named for a height, and up to where it is the one. */
const NAMED: readonly [upTo: number, inches: string][] = [
  [100, "12"],
  [110, "14"],
  [121, "16"],
  [136, "20"],
  [151, "24"],
  [166, "26"],
  [178, "27.5"],
  [Infinity, "29"],
];

export const SHORTEST = 90;
export const TALLEST = 195;

export const wheelFor = (cm: number): string => (NAMED.find(([upTo]) => cm <= upTo) ?? NAMED[NAMED.length - 1])[1];

export const suits = (inches: string, cm: number): boolean => {
  const riders = RIDERS[inches];
  return riders !== undefined && cm >= riders[0] && cm <= riders[1];
};

/** A height one of these wheels is made for: the middle of its riders. */
export function heightFor(sizes: readonly string[]): number | null {
  const riders = sizes.map((s) => RIDERS[s]).find((r) => r !== undefined);
  return riders ? Math.min(TALLEST, Math.round((riders[0] + riders[1]) / 2)) : null;
}

const BIKE = /بايسكل|بايسيكل|بسكل|دراجة|دراجه|bike|bicycle/i;
/** «21 سرعة» counts gears, not inches. */
const NOT_INCHES = /^\s*(?:سرعة|سرعات|سرعه|غيار|speed|gear|سنوات|سنين|سنة|years?|كغم|كيلو|kg|سم|cm|%|واط|فولط|w\b|v\b)/i;

const western = (text: string) => text.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[٫,](?=\d)/g, ".");

function inchesIn(text: string): string[] {
  const plain = western(text);
  return [...plain.matchAll(/\d+(?:\.\d+)?/g)].filter((m) => m[0] in RIDERS && !NOT_INCHES.test(plain.slice(m.index + m[0].length))).map((m) => m[0]);
}

/** The wheels a bike comes in, by its own name and sizes. Empty for
 *  everything that is not a bike, and for a bike that does not say. */
export function wheelSizes(p: Pick<Product, "name" | "options">): string[] {
  if (!BIKE.test(p.name)) return [];
  const sizes = (p.options ?? []).filter((o) => o.option_type === "size").flatMap((o) => o.values.flatMap(inchesIn));
  return [...new Set([...inchesIn(p.name), ...sizes])];
}
