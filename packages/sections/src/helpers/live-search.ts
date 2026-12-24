// =====================================================================
// live-search — the small list a search box filters while the shopper types
// =====================================================================
// No React, server-safe. The /search page builds the list from the products
// it already holds; the menu, which holds none, reads the same list from
// `GET /api/search`. Matching is the store's one matcher (product-search),
// so a suggestion and the results page never disagree.
// =====================================================================

import { isBookableService, matchesAllTokens, normalizeArabic, searchTokens } from "@scheniders/shared";
import type { LocaleCode } from "@scheniders/shared";
import type { Product } from "../types";
import { cardName } from "./product-name";
import { searchableText } from "./product-search";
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
  /** What the matcher reads, already folded (normalizeArabic). */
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
    text: normalizeArabic(searchableText(p, locale)),
  }));
}

/** Matches in the results page's order: what can be bought first. */
export function findEntries(entries: readonly SearchEntry[], query: string): SearchEntry[] {
  const tokens = searchTokens(query);
  if (tokens.length === 0) return [];
  const hits = entries.filter((e) => matchesAllTokens(e.text, tokens));
  return [...hits.filter((e) => e.buyable), ...hits.filter((e) => !e.buyable)];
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
    for (const f of /\s/.test(ch) ? " " : normalizeArabic(ch)) {
      folded += f;
      from.push(i);
    }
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
