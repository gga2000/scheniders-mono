// =====================================================================
// Which products stand in which strip of the outfit
// =====================================================================
// The merchant may point each strip at a category. Strips left empty look
// for one by its own name (tops, bottoms, shoes in the three languages), and
// two that find theirs are already an outfit: a third with nothing to show
// is not drawn. Otherwise the products are shared out in the merchant's
// order, one run per strip, in as many strips as have something to swipe.
// Only pieces with a photo that can be bought today stand in the outfit.
// Pure, tested on its own.
// =====================================================================

import type { Category, Product } from "../../../types";
import { productAxes } from "../../../helpers/variant-axes";
import { toKidsItem, type KidsItem } from "../../../helpers/kids-items";

export const MAX_STRIPS = 3;
const MAX_PIECES = 10;

export interface Piece extends KidsItem {
  image: string;
  /** Sizes that can be bought, for the line beside the piece. */
  sizes: string[];
  /** Swatch per colour name, for the picker. */
  hexes: Record<string, string>;
  /** Its variants did not come with the listing: chosen on its own page. */
  onPage: boolean;
}

export interface StripChoice {
  category_slug?: string;
}

const NAMES: readonly RegExp[] = [
  /قميص|قمصان|بلوز|تيشيرت|جاكيت|علوي|فوق|تنظ|shirt|top|blouse|jacket|knit|کراس/i,
  /بنطل|بناطيل|تنور|تنانير|جينز|سفلي|trouser|pant|skirt|jean|bottom|پانتۆڵ|تەنوورە/i,
  /حذاء|أحذية|احذية|جزم|بوت|shoe|sneaker|boot|heel|پێڵاو/i,
];

export function toPiece(p: Product): Piece | null {
  if (!p.image_url || p.is_archived || p.box_slots) return null;
  const item = toKidsItem(p);
  const onPage = p.sold_by_variant === true && item.variants.length === 0;
  const { colour, size } = productAxes(p);
  if (onPage ? (size ?? colour)?.values.every((v) => !v.available) : item.soldOut) return null;
  return {
    ...item,
    image: p.image_url,
    sizes: (size?.values ?? []).filter((s) => s.available).map((s) => s.label),
    hexes: Object.fromEntries((colour?.values ?? []).map((c) => [c.label, c.hex])),
    onPage,
  };
}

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

export function resolveStrips(
  choices: readonly StripChoice[],
  data: { products: readonly Product[]; categories: readonly Category[]; membership?: Record<string, string[]>; first?: Product },
): Piece[][] {
  const ordered = [...data.products].sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
  const pool = data.first ? [data.first, ...ordered.filter((p) => p.id !== data.first?.id)] : ordered;
  const pieces = pool.map(toPiece).filter((p): p is Piece => p !== null);
  const inCategory = (c: Category) =>
    pieces.filter((p) => p.categoryIds.includes(c.id) || data.membership?.[c.id]?.includes(p.id) === true);

  const strips = choices.slice(0, MAX_STRIPS);
  let categories: (Category | undefined)[] = strips.map((s) => data.categories.find((c) => c.slug === s.category_slug && s.category_slug));
  const untouched = categories.every((c) => !c);
  if (untouched) {
    const least = pieces.length > MAX_STRIPS ? 2 : 1;
    const named = namedCategories(data.categories, strips.length, (c) => inCategory(c).length >= least);
    if (named.length >= Math.min(2, strips.length)) categories = named;
  }
  const chosen = categories.map((c) => (c ? inCategory(c) : null));
  const taken = new Set(chosen.flatMap((list) => (list ?? []).map((p) => p.id)));
  const rest = pieces.filter((p) => !taken.has(p.id));
  const free = Math.min(chosen.filter((c) => c === null).length, untouched ? stripsFor(rest.length) : rest.length);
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
