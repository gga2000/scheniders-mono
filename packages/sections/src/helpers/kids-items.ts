// =====================================================================
// kids-items — a product as the Kids pieces show it
// =====================================================================
// The age grid, its product sheet and the product page's buy panel are
// client components; they get each product already reduced to what they
// draw, resolved on the server. Options and variants come from the real
// variant rows (the product page's full variants, or a listing's
// summaries), so a size that does not exist, or is closed, cannot be
// picked. Pure, and tested on its own.
// =====================================================================

import { ageRangeOf, type AgeRange, type PriceTier } from "@scheniders/shared";
import type { Product } from "../types";
import { cardName } from "./product-name";
import { isBuyable, unitsLeft } from "./stock";

const SIZE_NAME = /مقاس|قياس|قیاس|size|قەبارە/i;

export interface KidsOption {
  name: string;
  values: string[];
  /** The option a size suggestion applies to. */
  isSize: boolean;
}

export interface KidsVariant {
  id: string;
  name: string | null;
  price: number;
  values: Record<string, string>;
  available: boolean;
}

export interface KidsItem {
  id: string;
  href: string;
  name: string;
  price: number;
  image: string | null;
  range: AgeRange | null;
  categoryIds: string[];
  soldOut: boolean;
  /** Bought as one of its variants; empty when it has none. */
  options: KidsOption[];
  variants: KidsVariant[];
  /** Units the shopper may add of a product sold without variants. */
  maxQty: number;
  priceTiers?: PriceTier[];
}

function variantRows(p: Product): KidsVariant[] {
  if (p.variants && p.variants.length > 0) {
    return p.variants.map((v) => ({
      id: v.id,
      name: v.name ?? null,
      price: v.price,
      values: v.option_values ?? {},
      available: (v.stock_quantity ?? 0) - (v.reserved_quantity ?? 0) > 0,
    }));
  }
  const out: KidsVariant[] = [];
  for (const v of p.variant_summary ?? []) {
    // A summary without its row id (an older listing) cannot be added here.
    if (!v.id) continue;
    out.push({ id: v.id, name: v.name ?? null, price: v.price ?? p.price, values: v.option_values ?? {}, available: v.available > 0 });
  }
  return out;
}

function optionsOf(p: Product, variants: KidsVariant[]): KidsOption[] {
  const names: string[] = [];
  for (const o of p.options ?? []) if (!names.includes(o.name)) names.push(o.name);
  for (const v of variants) for (const k of Object.keys(v.values)) if (!names.includes(k)) names.push(k);
  return names
    .map((name) => {
      const declared = (p.options ?? []).find((o) => o.name === name);
      const values: string[] = [];
      for (const v of [...(declared?.values ?? []), ...variants.map((r) => r.values[name])]) {
        if (v && !values.includes(v) && variants.some((r) => r.values[name] === v)) values.push(v);
      }
      return { name, values, isSize: declared?.option_type === "size" || SIZE_NAME.test(name) };
    })
    .filter((o) => o.values.length > 0);
}

export function toKidsItem(p: Product): KidsItem {
  const variants = variantRows(p);
  const soldByVariant = p.sold_by_variant === true || variants.length > 0;
  const options = soldByVariant ? optionsOf(p, variants) : [];
  const anyVariantLeft = variants.some((v) => v.available);
  return {
    id: p.id,
    href: `/products/${encodeURIComponent(p.slug ?? p.id)}`,
    name: cardName(p),
    price: p.price,
    image: p.image_url ?? null,
    range: ageRangeOf(p),
    categoryIds: p.category_id ? [p.category_id] : [],
    soldOut: soldByVariant ? !anyVariantLeft : !isBuyable(p),
    options,
    variants: soldByVariant ? variants : [],
    maxQty: Math.max(0, unitsLeft(p)),
    ...(p.price_tiers ? { priceTiers: p.price_tiers } : {}),
  };
}

/** The products a kids' store lays out: not boxes or gift extras, in stock first. */
export function kidsProducts(products: Product[]): Product[] {
  const list = products.filter((p) => !p.box_slots && !p.gift_addon && !p.is_archived);
  return [...list.filter(isBuyable), ...list.filter((p) => !isBuyable(p))];
}

/** The variant a full choice names, or null while a choice is missing. */
export function chosenVariant(item: KidsItem, choice: Record<string, string>): KidsVariant | null {
  if (item.options.some((o) => !choice[o.name])) return null;
  return item.variants.find((v) => item.options.every((o) => v.values[o.name] === choice[o.name])) ?? null;
}

/** Whether `value` of `option` can still be bought with the rest of the choice. */
export function valueAvailable(item: KidsItem, choice: Record<string, string>, option: string, value: string): boolean {
  return item.variants.some(
    (v) =>
      v.available &&
      v.values[option] === value &&
      item.options.every((o) => o.name === option || !choice[o.name] || v.values[o.name] === choice[o.name]),
  );
}
