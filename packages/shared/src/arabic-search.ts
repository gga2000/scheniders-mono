// =====================================================================
// Arabic search normalisation
// =====================================================================
// Product search compared raw strings, so a shopper only found a product
// by typing it exactly as the merchant stored it. In Arabic that is a much
// bigger problem than in English, because the same word is routinely
// written several ways that all read identically:
//
//   أحمد / احمد / آحمد   — hamza on the alef, or not
//   عطرية / عطريه         — ta marbuta vs ha
//   ليلى / ليلي           — alef maqsura vs ya
//   ملكي / ملکی           — a Kurdish keyboard's kaf and ya
//   عِطْر / عطر             — with or without diacritics
//   ٢٠٠ / 200            — Arabic-Indic vs Western digits
//
// None of these are misspellings; they are all normal, and Iraqi shoppers
// type whichever their keyboard offers. Folding them to one form on BOTH
// sides of the comparison is what makes search work at all.
//
// This is normalisation, not fuzzy matching: every rule here maps
// characters that are genuinely interchangeable in search. Nothing guesses.
// =====================================================================

/** Harakat, sukun, shadda, superscript alef — never typed when searching. */
const DIACRITICS = /[ً-ْٰـۖ-ۭ]/g;

/** Every alef form folds to the bare alef. */
const ALEF = /[آأإٱ]/g;

const ARABIC_INDIC_ZERO = 0x0660; // ٠
const EASTERN_ARABIC_ZERO = 0x06f0; // ۰

/**
 * Fold a string to its searchable form. Applied identically to the query
 * and to the text being searched — normalising only one side would make
 * matching worse, not better.
 */
export function normalizeArabic(input: string): string {
  if (!input) return "";
  return (
    input
      // Presentation forms (ﻷ and friends) decompose to their real letters.
      .normalize("NFKC")
      .replace(DIACRITICS, "")
      .replace(ALEF, "ا")
      // Ta marbuta → ha: عطرية and عطريه are the same word.
      .replace(/ة/g, "ه")
      // Alef maqsura → ya: ليلى and ليلي are the same word.
      .replace(/ى/g, "ي")
      // Kurdish and Persian keyboards have their own ya and kaf.
      .replace(/ی/g, "ي")
      .replace(/ک/g, "ك")
      // Hamza carriers fold to their base letter.
      .replace(/ؤ/g, "و")
      .replace(/ئ/g, "ي")
      .replace(/ء/g, "")
      // Both Arabic digit sets fold to Western, so "٢٠٠" finds "200".
      .replace(/[٠-٩]/g, (d) =>
        String(d.charCodeAt(0) - ARABIC_INDIC_ZERO),
      )
      .replace(/[۰-۹]/g, (d) =>
        String(d.charCodeAt(0) - EASTERN_ARABIC_ZERO),
      )
      // Arabic comma and full stop behave as separators, like their Latin
      // counterparts.
      .replace(/[،؛؟۔]/g, " ")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim()
  );
}

/** Longest query the search page honours — anything past this is noise
 *  (a pasted paragraph, a probe) and would only widen the metadata title. */
export const SEARCH_QUERY_MAX_LENGTH = 100;

/** What was typed, as the search page answers it: one space between words,
 *  length-capped. The search box compares with the answered query this way. */
export function tidySearchQuery(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, SEARCH_QUERY_MAX_LENGTH).trim();
}

/** Split a query into normalised tokens, dropping empties. */
export function searchTokens(query: string): string[] {
  return normalizeArabic(query).split(" ").filter(Boolean);
}

/**
 * Does `haystack` contain every token? Both sides are normalised here, so
 * callers cannot accidentally compare a folded query against raw text.
 */
export function matchesAllTokens(haystack: string, tokens: readonly string[]): boolean {
  if (tokens.length === 0) return true;
  const hay = normalizeArabic(haystack);
  return tokens.every((token) => hay.includes(token));
}

/** The letter pairs of a word, counted. */
function pairs(word: string): Map<string, number> {
  const out = new Map<string, number>();
  for (let i = 0; i < word.length - 1; i++) {
    const pair = word.slice(i, i + 2);
    out.set(pair, (out.get(pair) ?? 0) + 1);
  }
  return out;
}

/** The shortest word without its long vowels that still says which word it is. */
const MIN_BONES = 4;
/** A match without the vowels is a little less sure than one with them. */
const BONES_WEIGHT = 0.9;

/** Shared letter pairs of two words, 0 to 1. */
function pairLikeness(x: string, y: string): number {
  if (x.length < 2 || y.length < 2) return 0;
  const left = pairs(x);
  let shared = 0;
  for (const [pair, n] of pairs(y)) shared += Math.min(n, left.get(pair) ?? 0);
  return (2 * shared) / (x.length + y.length - 2);
}

/**
 * How alike two words are spelled, 0 to 1. Foreign names are written in
 * Arabic with or without their long vowels («بيرسيفيرون», «برسفرون»), so two
 * words are also compared without ا و ي, unless little would be left («عود»
 * and «عيد»). For suggestions only, where a guess is labelled as one; search
 * results never use it.
 */
export function wordLikeness(a: string, b: string): number {
  const x = normalizeArabic(a);
  const y = normalizeArabic(b);
  if (x === y) return x ? 1 : 0;
  const bones = [x, y].map((word) => word.replace(/[اوي]/g, ""));
  const byBones = bones.every((word) => word.length >= MIN_BONES)
    ? BONES_WEIGHT * (bones[0] === bones[1] ? 1 : pairLikeness(bones[0], bones[1]))
    : 0;
  return Math.max(pairLikeness(x, y), byBones);
}
