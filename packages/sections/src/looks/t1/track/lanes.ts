// =====================================================================
// Track look — which lanes the opening section draws
// =====================================================================
// Pure, tested on its own. A lane is a real size with the products a shopper
// can order in it today; a product saved without a photo waits in the grid
// below, where its name shows. A shop sells more sizes than a screen holds,
// so the lanes shown first are the ones with the most to buy, shared between
// shoes (numbers) and clothes (letters); the rest open behind one control. A
// shop with no sizes gets its categories as lanes, and a shop with neither,
// or with only a product or two, gets plain numbered lanes.
// =====================================================================

import type { Category, Product } from "../../../types";
import { editorialUnitsLeft } from "../../../helpers/editorial-card";
import { productAxes } from "../../../helpers/variant-axes";
import { sizeFamily } from "./size-family";

export interface Lane {
  key: string;
  label: string;
  products: Product[];
}

export interface Lanes {
  /** solo: one product to a lane, always open. */
  mode: "sizes" | "categories" | "plain" | "solo";
  lanes: Lane[];
  /** Keys of the lanes drawn before «مقاسات أكثر». */
  first: string[];
}

const LETTERS = ["XXXS", "XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL", "4XL", "5XL", "6XL"];
const SOLO_MAX = 3;

function letterRank(label: string): number {
  const up = label.trim().toUpperCase().replace(/^2XL$/, "XXL").replace(/^3XL$/, "XXXL");
  const i = LETTERS.indexOf(up);
  return i < 0 ? LETTERS.length : i;
}

/** Numbers up the scale first, then letters from small to large. */
function bySize(a: Lane, b: Lane): number {
  const fa = sizeFamily(a.label);
  const fb = sizeFamily(b.label);
  if (fa !== fb) return fa === "number" ? -1 : 1;
  return fa === "number"
    ? parseFloat(a.label) - parseFloat(b.label) || a.label.localeCompare(b.label)
    : letterRank(a.label) - letterRank(b.label) || a.label.localeCompare(b.label);
}

/** Neighbouring lanes hold much the same products, so each one starts its line
 *  one product further along: the first photo differs from lane to lane. */
function staggered(lanes: Lane[], shown: string[]): Lane[] {
  const order = [...shown, ...lanes.map((l) => l.key).filter((k) => !shown.includes(k))];
  return lanes.map((l) => {
    const by = order.indexOf(l.key) % l.products.length;
    return { ...l, products: [...l.products.slice(by), ...l.products.slice(0, by)] };
  });
}

/** The fullest lanes of one family; on a tie, the middle of its scale. */
function fullest(lanes: Lane[]): Lane[] {
  const middle = (lanes.length - 1) / 2;
  return lanes
    .map((lane, i) => ({ lane, off: Math.abs(i - middle) }))
    .sort((a, b) => b.lane.products.length - a.lane.products.length || a.off - b.off)
    .map((x) => x.lane);
}

function pickFirst(lanes: Lane[], limit: number): string[] {
  // One lane behind a control saves no room: draw it.
  if (lanes.length <= limit + 1) return lanes.map((l) => l.key);
  const numbers = fullest(lanes.filter((l) => sizeFamily(l.label) === "number"));
  const letters = fullest(lanes.filter((l) => sizeFamily(l.label) === "letter"));
  const lead = numbers.length > 0 && (letters[0]?.products.length ?? 0) <= numbers[0].products.length ? [numbers, letters] : [letters, numbers];
  const out: string[] = [];
  for (let i = 0; out.length < limit && i < lanes.length; i++) {
    for (const family of lead) if (family[i] && out.length < limit) out.push(family[i].key);
  }
  return out;
}

export function buildLanes(
  products: readonly Product[],
  categories: readonly Category[],
  members: Record<string, string[]> | undefined,
  limit: number,
): Lanes {
  const pictured = products.filter((p) => p.image_url);
  const seen = pictured.length > 0 ? pictured : products;
  const buyable = seen.filter((p) => editorialUnitsLeft(p) > 0);
  const pool = buyable.length > 0 ? buyable : [...seen];

  if (pool.length > SOLO_MAX) {
    const bySizeLabel = new Map<string, Lane>();
    for (const p of pool) {
      for (const s of productAxes(p).size?.values ?? []) {
        if (!s.available) continue;
        const lane = bySizeLabel.get(s.label) ?? { key: `size-${s.label}`, label: s.label, products: [] };
        lane.products.push(p);
        bySizeLabel.set(s.label, lane);
      }
    }
    const sizes = [...bySizeLabel.values()].sort(bySize);
    if (sizes.filter((l) => l.products.length > 1).length >= 2) {
      const picked = pickFirst(sizes, limit);
      const first = sizes.filter((l) => picked.includes(l.key)).map((l) => l.key);
      return { mode: "sizes", lanes: staggered(sizes, first), first };
    }

    const byCategory = categories
      .map((c) => ({
        key: `cat-${c.id}`,
        label: c.name,
        products: pool.filter((p) => members?.[c.id]?.includes(p.id) || p.category_id === c.id),
      }))
      .filter((l) => l.products.length > 0);
    if (byCategory.length >= 2) {
      const first = byCategory.length <= limit + 1 ? byCategory : byCategory.slice(0, limit);
      return { mode: "categories", lanes: byCategory, first: first.map((l) => l.key) };
    }

    const half = Math.ceil(pool.length / 2);
    const lanes = [pool.slice(0, half), pool.slice(half)].map((list, i) => ({ key: `lane-${i + 1}`, label: String(i + 1), products: list }));
    return { mode: "plain", lanes, first: lanes.map((l) => l.key) };
  }

  const lanes = pool.map((p, i) => ({ key: `lane-${i + 1}`, label: String(i + 1), products: [p] }));
  return { mode: "solo", lanes, first: lanes.map((l) => l.key) };
}
