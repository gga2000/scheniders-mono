// =====================================================================
// variant-axes — a product's colours and sizes, from its real variants
// =====================================================================
// Clothing is sold as colour × size. The variant rows carry their value
// per option (`option_values`); the product's options say which one is the
// colour and which the size, in the merchant's order, with each colour's
// swatch. This turns both into the two rows a shopper picks from, each
// value marked available or not from the variants that really exist (a
// combination the merchant never created, or closed, cannot be picked).
// Pure: the editorial card, the colour/size picker and the gallery all
// read it, and it is tested on its own.
// =====================================================================

import type { Product, ProductOptionSummary } from "../types";

export interface ColourChoice {
  label: string;
  hex: string;
  /** The first photo of a variant in this colour, when the merchant added one. */
  image: string | null;
  available: boolean;
}

export interface SizeChoice {
  label: string;
  available: boolean;
  /** Units left across the matching variants (the keep-selling allowance
   *  counts as plenty, so it never reads as "few left"). */
  left: number;
}

export interface ProductAxes {
  colour: { name: string; values: ColourChoice[] } | null;
  size: { name: string; values: SizeChoice[] } | null;
}

interface Row {
  values: Record<string, string>;
  available: number;
  image: string | null;
}

/** How wide a colour's photo stands on its tile in the picker. Whoever asks for
 *  the photo in this size gets the very file the tile has loaded. */
export const COLOUR_TILE_SIZES = "72px";

const COLOUR_NAME = /لون|colou?r|ڕەنگ|رەنگ/i;
const SIZE_NAME = /مقاس|قياس|قیاس|size|قەبارە/i;

/** Common colour words as merchants type them, for colours set up without a swatch. */
const COLOUR_WORDS: Array<[RegExp, string]> = [
  [/أسود|اسود|black|ڕەش/i, "#1b1c1e"],
  [/أبيض|ابيض|white|سپی/i, "#f4f3ef"],
  [/أحمر|احمر|red|سوور/i, "#b3261e"],
  [/كحلي|navy/i, "#1f2a44"],
  [/خمري|ماروني|عنابي|burgundy|maroon|شەرابی/i, "#6f1a2c"],
  [/سماوي|sky/i, "#8fbfe0"],
  [/ليلكي|موف|lilac|lavender/i, "#b9a3d6"],
  [/كريمي|سكري|عاجي|cream|ivory/i, "#efe4cd"],
  [/خاكي|khaki/i, "#9a8a5c"],
  [/أزرق|ازرق|blue|شین/i, "#2f5fa7"],
  [/زيتوني|زيتي|olive/i, "#55602f"],
  [/أخضر|اخضر|green|سەوز/i, "#2f6b4f"],
  [/أصفر|اصفر|yellow|زەرد/i, "#e3b23c"],
  [/بيج|beige/i, "#c9a77c"],
  [/بني|جوزي|brown|قاوەیی/i, "#7a4b2a"],
  [/رمادي|رصاصي|gr[ae]y/i, "#9a9c9e"],
  [/وردي|زهري|pink/i, "#e8a0b4"],
  [/بنفسجي|purple|مۆر/i, "#6b4c9a"],
  [/برتقالي|orange/i, "#e07b39"],
  [/ذهبي|gold/i, "#c9a227"],
  [/فضي|silver/i, "#c0c2c4"],
];

/** Cheap, deterministic colour from a label the dictionary does not know. */
export function labelToColour(label: string): string {
  let h = 0;
  for (let i = 0; i < label.length; i++) h = (h * 31 + label.charCodeAt(i)) >>> 0;
  return `hsl(${h % 360} 45% 60%)`;
}

export function colourHex(label: string, option?: ProductOptionSummary | null): string {
  const set = option?.values_metadata?.find((m) => m?.label === label)?.hex;
  if (set && /^#[0-9a-f]{3,8}$/i.test(set)) return set;
  const word = COLOUR_WORDS.find(([re]) => re.test(label));
  return word ? word[1] : labelToColour(label);
}

function rowsOf(product: Product): Row[] {
  if (product.variants && product.variants.length > 0) {
    return product.variants.map((v) => ({
      values: v.option_values ?? {},
      available: Math.max(0, (v.stock_quantity ?? 0) - (v.reserved_quantity ?? 0)),
      image: v.image_url ?? null,
    }));
  }
  return (product.variant_summary ?? []).map((v) => ({
    values: v.option_values ?? {},
    available: Math.max(0, v.available),
    image: v.image_url,
  }));
}

/** The option that plays `role`: by its declared type, else by its name. */
function findOption(
  product: Product,
  rows: Row[],
  role: "color" | "size",
): { name: string; option: ProductOptionSummary | null } | null {
  const options = product.options ?? [];
  const typed = options.find((o) => o.option_type === role);
  if (typed) return { name: typed.name, option: typed };
  const re = role === "color" ? COLOUR_NAME : SIZE_NAME;
  const named = options.find((o) => re.test(o.name));
  if (named) return { name: named.name, option: named };
  const key = rows.flatMap((r) => Object.keys(r.values)).find((k) => re.test(k));
  return key ? { name: key, option: null } : null;
}

/** Values in the merchant's order, then any the rows carry that the option does not list. */
function orderedValues(name: string, option: ProductOptionSummary | null, rows: Row[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of [...(option?.values ?? []), ...rows.map((r) => r.values[name])]) {
    if (!v || seen.has(v)) continue;
    seen.add(v);
    out.push(v);
  }
  return out;
}

/**
 * The colours and sizes of `product`. With `colour` given, a size is
 * available only in that colour (picking beige, then XL that exists only in
 * black, must not look possible). A product with no variants has neither.
 */
export function productAxes(product: Product, colour?: string | null): ProductAxes {
  const rows = rowsOf(product);
  if (rows.length === 0) return { colour: null, size: null };
  const c = findOption(product, rows, "color");
  const z = findOption(product, rows, "size");

  const colourAxis = c
    ? {
        name: c.name,
        values: orderedValues(c.name, c.option, rows).map((label) => {
          const mine = rows.filter((r) => r.values[c.name] === label);
          return {
            label,
            hex: colourHex(label, c.option),
            image: mine.find((r) => r.image)?.image ?? null,
            available: mine.some((r) => r.available > 0),
          };
        }),
      }
    : null;

  const sizeAxis = z
    ? {
        name: z.name,
        values: orderedValues(z.name, z.option, rows).map((label) => {
          const mine = rows.filter(
            (r) => r.values[z.name] === label && (!c || !colour || r.values[c.name] === colour),
          );
          const left = mine.reduce((sum, r) => sum + r.available, 0);
          return { label, available: left > 0, left };
        }),
      }
    : null;

  return { colour: colourAxis, size: sizeAxis };
}

/**
 * The variant matching every pick, or null while a pick is missing. Every
 * option the variants carry must be picked: a coat is never bought as
 * "beige, some size".
 */
export function variantForPicks<V extends { option_values?: Record<string, string> | null }>(
  variants: readonly V[],
  picks: Record<string, string | null | undefined>,
): V | null {
  const keys = new Set(variants.flatMap((v) => Object.keys(v.option_values ?? {})));
  if (keys.size === 0) return null;
  for (const k of keys) if (!picks[k]) return null;
  return variants.find((v) => [...keys].every((k) => v.option_values?.[k] === picks[k])) ?? null;
}

export interface OptionRow {
  name: string;
  kind: "colour" | "chips";
  values: Array<{ label: string; hex: string | null; available: boolean; left: number; image: string | null }>;
}

/**
 * Every option the product's variants carry, in the merchant's order, each
 * value marked buyable given the shopper's other picks so far (a value is
 * open when some variant with it, and with every other pick, can be
 * bought). The colour option draws as swatches, the rest as chips.
 */
export function optionRows(product: Product, picks: Record<string, string | null | undefined>): OptionRow[] {
  const rows = rowsOf(product);
  if (rows.length === 0) return [];
  const keys: string[] = [];
  for (const o of product.options ?? []) if (rows.some((r) => r.values[o.name])) keys.push(o.name);
  for (const r of rows) for (const k of Object.keys(r.values)) if (!keys.includes(k)) keys.push(k);
  const colour = findOption(product, rows, "color");

  return keys.map((name) => {
    const option = (product.options ?? []).find((o) => o.name === name) ?? null;
    const isColour = colour?.name === name;
    const others = Object.entries(picks).filter(([k, v]) => k !== name && v);
    return {
      name,
      kind: isColour ? "colour" : "chips",
      values: orderedValues(name, option, rows).map((label) => {
        const mine = rows.filter(
          (r) => r.values[name] === label && others.every(([k, v]) => r.values[k] === v),
        );
        const left = mine.reduce((sum, r) => sum + r.available, 0);
        return {
          label,
          hex: isColour ? colourHex(label, option) : null,
          available: left > 0,
          left,
          image: rows.find((r) => r.values[name] === label && r.image)?.image ?? null,
        };
      }),
    };
  });
}
