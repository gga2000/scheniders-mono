// Which numbers can stand on the player's back, and what is in stock in each.
// Pure, tested on its own. A number is a real size that can be bought today. A
// shop without sizes plays by department: he wears the department's name, and
// its place on the list is his number.

import type { Category, Product } from "../../../types";
import { productAxes } from "../../../helpers/variant-axes";
import { toPiece, type Piece } from "../piece";
import { sizeFamily } from "./size-family";

/** Boxes of the ladder, and pieces shown for one of them. */
const MOST_SIZES = 24;
const MOST_DEPARTMENTS = 11;
const MOST_PIECES = 12;

/** A piece under one number: its place in the team, its price there, and the
 *  size by the name this piece gives it ("xl", "XL"). */
export interface Kit {
  at: number;
  price: number;
  size?: string;
}

export interface Shirt {
  /** What stands in its box of the ladder. */
  label: string;
  kits: Kit[];
  /** The shop has more than is shown. */
  more: boolean;
}

export interface Team {
  by: "size" | "department";
  shirts: Shirt[];
  /** The one he wears first: the most to buy, in the middle of the scale. */
  first: number;
  pieces: Piece[];
}

const LETTERS = ["XXXS", "XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL", "4XL", "5XL", "6XL"];

function letterRank(label: string): number {
  const at = LETTERS.indexOf(label.replace(/^2XL$/, "XXL").replace(/^3XL$/, "XXXL"));
  return at < 0 ? LETTERS.length : at;
}

/** Numbers up the scale first, then letters from small to large. */
function bySize(a: string, b: string): number {
  const number = sizeFamily(a) === "number";
  if (number !== (sizeFamily(b) === "number")) return number ? -1 : 1;
  return (number ? parseFloat(a) - parseFloat(b) : letterRank(a) - letterRank(b)) || a.localeCompare(b, undefined, { numeric: true });
}

interface Group {
  label: string;
  goods: { piece: Piece; price: number; size?: string }[];
}

/** The cheapest this piece sells for in one size. */
function priceIn(piece: Piece, size: string): number {
  const axis = piece.options.find((o) => o.isSize)?.name;
  const prices = piece.variants.filter((v) => v.available && axis && v.values[axis] === size).map((v) => v.price);
  return prices.length > 0 ? Math.min(...prices) : piece.price;
}

function sizesOf(goods: readonly { product: Product; piece: Piece }[]): Group[] {
  const groups = new Map<string, Group>();
  for (const { product, piece } of goods) {
    for (const { label, available } of productAxes(product).size?.values ?? []) {
      const key = label.trim().toUpperCase();
      if (!available || !key) continue;
      const group = groups.get(key) ?? { label: label.trim(), goods: [] };
      group.goods.push({ piece, price: priceIn(piece, label), size: label });
      groups.set(key, group);
    }
  }
  const all = [...groups];
  const kept = all.length > MOST_SIZES ? all.sort((a, b) => b[1].goods.length - a[1].goods.length).slice(0, MOST_SIZES) : all;
  return kept.sort((a, b) => bySize(a[0], b[0])).map(([, group]) => group);
}

function departmentsOf(goods: readonly { product: Product; piece: Piece }[], categories: readonly Category[], members: Record<string, string[]> | undefined): Group[] {
  return categories
    .map((c) => ({
      label: c.name,
      goods: goods.flatMap(({ product, piece }) => (members?.[c.id]?.includes(piece.id) || product.category_id === c.id ? [{ piece, price: piece.price }] : [])),
    }))
    .filter((g) => g.goods.length > 0)
    .slice(0, MOST_DEPARTMENTS);
}

function fullest(groups: readonly Group[]): number {
  const middle = (groups.length - 1) / 2;
  return groups
    .map((g, i) => ({ i, goods: g.goods.length, off: Math.abs(i - middle) }))
    .sort((a, b) => b.goods - a.goods || a.off - b.off)[0].i;
}

/** Nothing when there is no choice to make: one size or none, one department. */
export function teamOf(products: readonly Product[], categories: readonly Category[], members?: Record<string, string[]>): Team | null {
  const goods = products.flatMap((product) => {
    const piece = toPiece(product);
    return piece ? [{ product, piece }] : [];
  });
  const sizes = sizesOf(goods);
  const by = sizes.length > 1 ? "size" : "department";
  const groups = by === "size" ? sizes : departmentsOf(goods, categories, members);
  if (groups.length < 2) return null;

  // A piece that stands under many numbers is sent to the page once.
  const pieces: Piece[] = [];
  const places = new Map<string, number>();
  const place = (piece: Piece) => {
    const at = places.get(piece.id) ?? pieces.push(piece) - 1;
    places.set(piece.id, at);
    return at;
  };
  return {
    by,
    shirts: groups.map((g) => ({
      label: g.label,
      kits: g.goods.slice(0, MOST_PIECES).map(({ piece, ...kit }) => ({ at: place(piece), ...kit })),
      more: g.goods.length > MOST_PIECES,
    })),
    first: fullest(groups),
    pieces,
  };
}
