// How these scenes find the products they speak about: the merchant's own
// picks, else what can be bought and whose name says it is that.

import { normalizeArabic } from "@scheniders/shared";
import { pickedProducts, type PickSource } from "../../helpers/picked-products";
import type { Product } from "../../types";
import { chooseProducts } from "../t3/shared";

/** Whether a name says something. It gets the letters `normalizeArabic` leaves. */
export type Says = (name: string) => boolean;

/** One word as it can stand in a name: whole, one or many, and with what
 *  Arabic writes on to it. «سماعة» is in «للسماعات»; «شغل» is not in «مشغل»,
 *  nor «تصميم» in «بتصميم نحيف», «car» in «SD card» or «omen» in «women». */
function whole(word: string): RegExp {
  if (/^[a-z]/.test(word)) return new RegExp(`(?:^|[^a-z])${word.replace(/(...)s$/, "$1")}s?(?![a-z])`);
  return new RegExp(`(?:^|[^\\p{L}])و?(?:ال|لل|ل)?${word.replace(/(...)(?:ات|ه)$/, "$1")}(?:ه|ا|ي|يه|ات|ين|ز)?(?!\\p{L})`, "u");
}

/** A name has one of these, with all of its words in any order. */
export function named(...phrases: readonly string[]): Says {
  const wanted = phrases
    .map((phrase) => (normalizeArabic(phrase).match(/[\p{L}\p{N}]+/gu) ?? []).map(whole))
    // One left empty in a language says nothing; it is not in every name.
    .filter((words) => words.length > 0);
  return (name) => wanted.some((words) => words.every((word) => word.test(name)));
}

/** The merchant's picks, else what is named so: all the first test finds,
 *  then what only the next one finds. */
export function findNamed(ctx: PickSource, picks: readonly string[], ...tests: readonly Says[]): Product[] {
  const picked = pickedProducts(picks, ctx);
  if (picked.length > 0) return picked;
  const names = chooseProducts([], ctx, ctx.products.length).map((p) => [p, normalizeArabic(p.name)] as const);
  return [...new Set(tests.flatMap((says) => names.filter(([, name]) => says(name)).map(([p]) => p)))];
}
