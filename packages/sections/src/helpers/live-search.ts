// =====================================================================
// live-search — the small list a search box filters while the shopper types
// =====================================================================
// No React, server-safe. The /search page builds the list from the products
// it already holds; the menu, which holds none, reads the same list from
// `GET /api/search`. Matching is the store's one matcher (product-search),
// so a suggestion and the results page never disagree.
// =====================================================================

import { isBookableService, normalizeArabic, searchTokens } from "@scheniders/shared";
import type { LocaleCode } from "@scheniders/shared";
import type { Product } from "../types";
import { cardName } from "./product-name";
import { searchableDetails, searchableNames } from "./product-search";
import { isBuyable } from "./stock";

export interface SearchEntry {
  id: string;
  /** Store-relative, for StoreLink. */
  href: string;
  name: string;
  image: string | null;
  price: number;
  /** The price before a discount, only when it is higher. */
  was: number | null;
  buyable: boolean;
  /** What the matcher reads, already folded (normalizeArabic): its names, and
   *  everything else about it. */
  names: string;
  text: string;
}

export function searchEntries(products: readonly Product[], locale: LocaleCode): SearchEntry[] {
  return products.map((p) => ({
    id: p.id,
    href: `/products/${p.slug ?? p.id}`,
    name: cardName(p),
    image: p.image_url ?? null,
    price: p.price,
    was: p.compare_at_price != null && p.compare_at_price > p.price ? p.compare_at_price : null,
    buyable: isBookableService(p) || isBuyable(p),
    names: normalizeArabic(searchableNames(p)),
    text: normalizeArabic(searchableDetails(p, locale)),
  }));
}

/**
 * The order answers come in: a name that holds every typed word, then a
 * product that only mentions them (a note, the description), and within each
 * what can be bought first. The results page and the list under a search box
 * both use it.
 */
export function inAnswerOrder<T>(
  found: readonly T[],
  read: (item: T) => { named: boolean; buyable: boolean },
): T[] {
  return found
    .map((item) => {
      const { named, buyable } = read(item);
      return { item, place: (named ? 0 : 2) + (buyable ? 0 : 1) };
    })
    .sort((a, b) => a.place - b.place)
    .map(({ item }) => item);
}

/** The products that match, in the results page's order. */
export function findEntries(entries: readonly SearchEntry[], query: string): SearchEntry[] {
  const words = searchTokens(query);
  if (words.length === 0) return [];
  return inAnswerOrder(
    entries.filter((e) => words.every((word) => e.names.includes(word) || e.text.includes(word))),
    (e) => ({ named: words.every((word) => e.names.includes(word)), buyable: e.buyable }),
  );
}

/**
 * The name cut where the typed letters are, so they can be marked: «ف» marks
 * the ف of «خير فيوجن». Letters are compared folded, as the matcher does.
 */
export function markMatches(name: string, query: string): Array<{ text: string; hit: boolean }> {
  const chars = Array.from(name);
  let folded = "";
  /** For each folded letter, the letter of `name` it came from. */
  const from: number[] = [];
  chars.forEach((ch, i) => {
    const plain = /\s/.test(ch) ? " " : normalizeArabic(ch);
    folded += plain;
    // One place per unit of the string, as indexOf counts: an emoji has two.
    for (let unit = 0; unit < plain.length; unit++) from.push(i);
  });
  const hit = new Set<number>();
  for (const token of searchTokens(query)) {
    const at = folded.indexOf(token);
    if (at < 0) continue;
    for (let i = from[at]; i <= from[at + token.length - 1]; i++) hit.add(i);
  }
  const parts: Array<{ text: string; hit: boolean }> = [];
  chars.forEach((ch, i) => {
    const last = parts[parts.length - 1];
    if (last && last.hit === hit.has(i)) last.text += ch;
    else parts.push({ text: ch, hit: hit.has(i) });
  });
  return parts;
}
