// Where a dress ends on a woman. A length is measured the way shops do it,
// from the top of the shoulder down, and the body's own proportions say
// where that falls: they hold within a few centimetres for most women, so
// the section calls every length «تقريباً».

import type { Product } from "../../../types";

export type Place = "above" | "knee" | "calf" | "ankle" | "floor" | "drags";

/** From the shoulder to the floor, as a part of the height. */
export const TO_FLOOR = 0.86;
/** The shortest and the longest that can be pulled, the same way. */
const LEAST = 0.52;
const MOST = 0.89;

const ENDS: readonly [upTo: number, place: Place][] = [
  [0.54, "above"],
  [0.625, "knee"],
  [0.74, "calf"],
  [0.83, "ankle"],
  [0.88, "floor"],
  [Infinity, "drags"],
];

export const SHORTEST = 145;
export const TALLEST = 180;

export const placeOf = (cm: number, height: number): Place => (ENDS.find(([upTo]) => cm / height <= upTo) ?? ENDS[ENDS.length - 1])[1];

export const lengthsFor = (height: number): readonly [least: number, most: number] => [Math.round(height * LEAST), Math.round(height * MOST)];

export const within = (cm: number, height: number): number => {
  const [least, most] = lengthsFor(height);
  return Math.min(most, Math.max(least, Math.round(cm)));
};

const HANGS = /نفنوف|نفانيف|فستان|فساتين|تنور[ةه]|عبا[يء][ةه]|عبايات|جلابي[ةه]|دشداش[ةه]|قفطان|كراس|dress|skirt|gown|abaya|kaftan/i;
const SAYS = /(?:طول(?:ه|ها|ة)?|length|long)\D{0,14}(\d{2,3})\s*(?:سم|cm)|(\d{2,3})\s*(?:سم|cm)\s*(?:طول|long)/i;

const western = (text: string) => text.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

/** Something with a hem whose length matters. */
export const hangs = (p: Pick<Product, "name">): boolean => HANGS.test(p.name);

/** The length its own words give, in centimetres; null when they do not. */
export function lengthIn(p: Pick<Product, "name" | "short_description" | "description">): number | null {
  const found = SAYS.exec(western([p.name, p.short_description, p.description].filter(Boolean).join(" . ")));
  const cm = Number(found?.[1] ?? found?.[2]);
  return cm >= 70 && cm <= 160 ? cm : null;
}
