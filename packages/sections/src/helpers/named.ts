// What a product's name says it is, read by whole words: for the sections that
// pick the shop's products for something by their names.

import { normalizeArabic } from "@scheniders/shared";

/** Whether a name says something. */
export type Says = (name: string) => boolean;

/** One word as it can stand in a name: whole, one or many, and with what
 *  Arabic writes on to it. «سماعة» is in «للسماعات», but «شغل» is not in
 *  «مشغل», nor "car" in "SD card". */
function whole(word: string): RegExp {
  if (/^[a-z]/.test(word)) return new RegExp(`(?:^|[^a-z])${word.replace(/(..[^s])s$/, "$1")}(?:e?s)?(?![a-z])`);
  return new RegExp(`(?:^|[^\\p{L}])و?(?:ال|لل|ل)?${word.replace(/(...)(?:ات|ه)$/, "$1")}(?:ه|ا|ي|يه|ات|ين|ز)?(?!\\p{L})`, "u");
}

/** A name has one of these phrases, with all of its words in any order. */
export function named(phrases: readonly string[]): Says {
  const wanted = phrases
    .map((phrase) => (normalizeArabic(phrase).match(/[\p{L}\p{N}]+/gu) ?? []).map(whole))
    // One left empty says nothing; it is not in every name.
    .filter((words) => words.length > 0);
  return (name) => {
    const letters = normalizeArabic(name);
    return wanted.some((words) => words.every((word) => word.test(letters)));
  };
}
