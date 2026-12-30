// =====================================================================
// Which products stand in which strip of the outfit
// =====================================================================
// The merchant may point each strip at a category. Strips left empty look
// for one by its own name (tops, bottoms, shoes in the three languages), and
// two that find theirs are already an outfit: a third with nothing to show
// is not drawn. Otherwise the products are shared out in the merchant's
// order, one run per strip, in as many strips as have something to swipe.
// Only pieces with a photo that can be bought today stand in the outfit.
//
// A page holds the shop's newest products, and in a big shop those may all be
// shirts: `stripPicks` has it read the first pieces of every strip as well.
// Pure, tested on its own.
// =====================================================================

import type { StoreConfigV2 } from "@scheniders/shared";
import type { ShopShelves } from "../../../_types";
import { picksFrom } from "../../../helpers/picked-products";
import type { Category, Product } from "../../../types";
import { toPiece, type Piece } from "../piece";

export const MAX_STRIPS = 3;
const MAX_PIECES = 10;

export interface StripChoice {
  category_slug?: string;
}

const NAMES: readonly RegExp[] = [
  /قميص|قمصان|بلوز|تيشيرت|جاكيت|علوي|فوق|تنظ|shirt|top|blouse|jacket|knit|کراس/i,
  /بنطل|بناطيل|تنور|تنانير|جينز|سفلي|trouser|pant|skirt|jean|bottom|پانتۆڵ|تەنوورە/i,
  /حذاء|أحذية|احذية|جزم|بوت|shoe|sneaker|boot|heel|پێڵاو/i,
];

/** Contiguous runs, the longer ones first: 12 over 3 is 1-4, 5-8, 9-12. */
function shareOut<T>(list: readonly T[], parts: number): T[][] {
  const out: T[][] = [];
  let from = 0;
  for (let i = 0; i < parts; i++) {
    const n = Math.ceil((list.length - from) / (parts - i));
    out.push(list.slice(from, from + n));
    from += n;
  }
  return out;
}

/** Strips worth drawing for `n` products: two or more in each, so none stands
 *  alone in a row that swipes. Three or fewer stand together, one in each. */
const stripsFor = (n: number): number => (n > MAX_STRIPS ? Math.min(MAX_STRIPS, Math.floor(n / 2)) : n);

/** The category each kind of piece is kept in, found by name: top to bottom,
 *  none used twice, and only with enough in it to fill its strip. */
function namedCategories(categories: readonly Category[], strips: number, holds: (c: Category) => boolean): Category[] {
  const found: Category[] = [];
  for (const name of NAMES.slice(0, strips)) {
    const c = categories.find((x) => !found.includes(x) && name.test(`${x.name} ${x.name_en ?? ""}`) && holds(x));
    if (c) found.push(c);
  }
  return found;
}

/** What each strip is filled from: the category the merchant chose for it or,
 *  when he chose none at all, the ones found by name, if they make an outfit.
 *  `holds`: a category has enough in it to fill a strip. */
function stripCategories(choices: readonly StripChoice[], categories: readonly Category[], holds: (c: Category) => boolean): (Category | undefined)[] {
  const own = choices.map((s) => categories.find((c) => s.category_slug && c.slug === s.category_slug));
  if (own.some(Boolean)) return own;
  const named = namedCategories(categories, choices.length, holds);
  return named.length >= Math.min(2, choices.length) ? named : own;
}

/** The first products of every strip's category (`SectionDefinition.picks`). */
export function stripPicks(raw: unknown, _commerce?: StoreConfigV2["commerce"] | null, shelves?: ShopShelves): string[] {
  const stored = (raw as { strips?: unknown } | null)?.strips;
  const slugs = picksFrom("strips", "category_slug")(raw);
  const choices: StripChoice[] = slugs.length > 0 ? slugs.map((category_slug) => ({ category_slug })) : Array.isArray(stored) ? stored.map(() => ({})) : [];
  const held = (c: Category) => shelves?.category_product_ids?.[c.id] ?? [];
  return stripCategories(choices.slice(0, MAX_STRIPS), shelves?.categories ?? [], (c) => held(c).length > 1).flatMap((c) => (c ? held(c).slice(0, MAX_PIECES) : []));
}

export function resolveStrips(
  choices: readonly StripChoice[],
  data: { products: readonly Product[]; categories: readonly Category[]; membership?: Record<string, string[]>; first?: Product },
): Piece[][] {
  const ordered = [...data.products].sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
  const pool = data.first ? [data.first, ...ordered.filter((p) => p.id !== data.first?.id)] : ordered;
  const pieces = pool.filter((p) => p.image_url).map(toPiece).filter((p): p is Piece => p !== null);
  const inCategory = (c: Category) =>
    pieces.filter((p) => p.categoryIds.includes(c.id) || data.membership?.[c.id]?.includes(p.id) === true);

  const least = pieces.length > MAX_STRIPS ? 2 : 1;
  const chosen = stripCategories(choices.slice(0, MAX_STRIPS), data.categories, (c) => inCategory(c).length >= least).map((c) => (c ? inCategory(c) : null));
  const taken = new Set(chosen.flatMap((list) => (list ?? []).map((p) => p.id)));
  const rest = pieces.filter((p) => !taken.has(p.id));
  const empty = chosen.filter((c) => c === null).length;
  const free = Math.min(empty, empty === chosen.length ? stripsFor(rest.length) : rest.length);
  // The product being viewed leads its own strip, so it must not also move
  // the runs: they are cut from the merchant's order.
  const cut = data.first ? [...rest].sort((a, b) => ordered.findIndex((p) => p.id === a.id) - ordered.findIndex((p) => p.id === b.id)) : rest;
  const runs = free > 0 ? shareOut(cut, free) : [];
  return chosen
    .map((list) => list ?? runs.shift() ?? [])
    .map((list) => {
      const lead = list.find((p) => p.id === data.first?.id);
      return (lead ? [lead, ...list.filter((p) => p !== lead)] : list).slice(0, MAX_PIECES);
    })
    .filter((list) => list.length > 0);
}
