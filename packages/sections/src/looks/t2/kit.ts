// Shared by the five t2 looks (phones, gaming, appliances, car, tools): the
// short shopper lines, stock and price reading, and the starter photo rule.
// Server-safe: no hooks, no "use client".

import type { CSSProperties } from "react";
import { CAR_FIT_KEY, EXAMPLE_PRODUCT_ID_PREFIX, resolveI18n, type LocaleCode, type ResolvedProductAttribute } from "@scheniders/shared";
import type { Product } from "../../types";
import { editorialUnitsLeft } from "../../helpers/editorial-card";
import { discountPercent } from "../../helpers/format";
import { attributeLabel, attributeValueText } from "../../helpers/key-spec";
import { nameWidth, wordWidth } from "../../helpers/name-width";
import { cardName } from "../../helpers/product-name";
import { readsRtl } from "../../helpers/reading";
import { productAxes, type ColourChoice } from "../../helpers/variant-axes";

const STRINGS = {
  add: { ar: "ضيف للسلة", en: "Add to cart", ku: "بخە ناو سەبەتە" },
  add_short: { ar: "ضيف", en: "Add", ku: "زیادکە" },
  add_named: { ar: "ضيف {name} للسلة", en: "Add {name} to cart", ku: "{name} بخە ناو سەبەتە" },
  options: { ar: "اختار", en: "Choose", ku: "هەڵبژێرە" },
  open: { ar: "شوفه", en: "View", ku: "ببینە" },
  more: { ar: "زيد", en: "More", ku: "زیاتر" },
  less: { ar: "نقّص", en: "Less", ku: "کەمتر" },
  sold_out: { ar: "خلص", en: "Sold out", ku: "نەماوە" },
  left: { ar: "باقي {n}", en: "{n} left", ku: "{n} ماوە" },
  cart: { ar: "السلة", en: "Cart", ku: "سەبەتە" },
  menu: { ar: "القائمة", en: "Menu", ku: "مێنیو" },
  close: { ar: "سدّ", en: "Close", ku: "دابخە" },
  search: { ar: "دوّر", en: "Search", ku: "بگەڕێ" },
  sections: { ar: "الأقسام", en: "Sections", ku: "بەشەکان" },
  all: { ar: "كل المنتجات", en: "All products", ku: "هەموو بەرهەمەکان" },
  home: { ar: "الرئيسية", en: "Home", ku: "سەرەکی" },
  whatsapp: { ar: "واتساب", en: "WhatsApp", ku: "واتسئاپ" },
  call: { ar: "اتصل بينا", en: "Call us", ku: "پەیوەندیمان پێوە بکە" },
  cod: { ar: "الدفع كاش عند الاستلام", en: "Cash on delivery", ku: "پارەدان لە کاتی گەیاندن" },
  next: { ar: "التالي", en: "Next", ku: "دواتر" },
  previous: { ar: "السابق", en: "Previous", ku: "پێشوو" },
  slide: { ar: "الصورة {n}", en: "Photo {n}", ku: "وێنەی {n}" },
} as const;

export type T2StringKey = keyof typeof STRINGS;

export function t2String(key: T2StringKey, locale: LocaleCode, vars: Record<string, string | number> = {}): string {
  let s: string = resolveI18n(STRINGS[key], locale);
  for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
  return s;
}

/** Arabic and Kurdish sections lay themselves out from the right; the
 *  document itself stays LTR (a class, never `dir`). The text's side is said
 *  too: left to itself a line takes the side of its own first letter
 *  (globals.css), so «iPhone 15» would stand on the left of an Arabic page. */
export const flow = (locale: LocaleCode): string => (readsRtl(locale) ? "[direction:rtl] text-right" : "[direction:ltr] text-left");

/** A button in the main colour on an ink ground: with a main colour as dark as
 *  the ink (black, navy) it keeps a light edge; with any other the edge is the
 *  button's own colour. */
export const INK_EDGE = "shadow-[inset_0_0_0_1.5px_var(--bk-primary-on-ink)]";

export const productHref = (p: Pick<Product, "slug" | "id">): string =>
  `/products/${encodeURIComponent(p.slug ?? p.id)}`;

export interface CardFacts {
  name: string;
  href: string;
  left: number;
  soldOut: boolean;
  low: boolean;
  /** Real saving as a whole percent, or null. */
  off: number | null;
  /** Sold in options: the card opens the product instead of adding it. */
  needsChoice: boolean;
  colours: ColourChoice[];
}

export function cardFacts(product: Product, lowAt?: number): CardFacts {
  const left = editorialUnitsLeft(product);
  const soldOut = left <= 0;
  return {
    name: cardName(product),
    href: productHref(product),
    left,
    soldOut,
    low: !soldOut && lowAt != null && left <= lowAt,
    off: discountPercent(product.price, product.compare_at_price),
    needsChoice: product.sold_by_variant === true || (product.box_slots ?? 0) > 0 || product.booking_enabled === true,
    colours: productAxes(product).colour?.values.slice(0, 4) ?? [],
  };
}

/** What the browser half of an add button needs of a product, and no more. */
export interface AddItem {
  id: string;
  name: string;
  price: number;
  image_url: string | null;
  price_tiers?: Product["price_tiers"];
  max: number;
}

export const toAddItem = (p: Product): AddItem => ({
  id: p.id,
  name: p.name,
  price: p.price,
  image_url: p.image_url ?? null,
  ...(p.price_tiers ? { price_tiers: p.price_tiers } : {}),
  max: editorialUnitsLeft(p),
});

export interface Spec {
  key: string;
  label: string;
  value: string;
  /** The amount behind a counted value: what two products are compared by. */
  amount?: Amount;
}
export interface Amount {
  number: number;
  unit: string;
}

/** Latin digits, whatever keyboard they were typed on. */
export const latinDigits = (s: string): string =>
  s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));

/** «5000 ملي أمبير» → 5000 and its unit; null when it is not one amount. */
export function writtenAmount(value: string): Amount | null {
  const m = /^(\d[\d,]*(?:\.\d+)?)\s*([^\d]*)$/.exec(latinDigits(value).trim());
  const number = m ? Number(m[1].replace(/,/g, "")) : NaN;
  return m && number > 0 ? { number, unit: m[2].trim() } : null;
}

/** A list in groups as one line: «الطول (سم): 200 · العرض (سم): 90». */
const groupsText = (a: Extract<ResolvedProductAttribute, { kind: "group_list" }>, locale: LocaleCode): string =>
  a.def.group_keys
    .flatMap((g) => (a.value[g.key] ? [`${resolveI18n(g.label_i18n, locale).trim() || g.key}: ${a.value[g.key].join("، ")}`] : []))
    .join(" · ");

/** The «غيرها» at the end of a ready list («الماركة: غيرها»): it files the
 *  product for the owner and tells a shopper nothing. */
const saysNothing = (a: ResolvedProductAttribute): boolean =>
  a.kind === "enum" && a.option.value === "other" && a.option.label_i18n?.en === "Other";

/** A card written as a label and a value («البطارية: 5000»). One with a photo
 *  or a full sentence is a note, and keeps both. */
const readsAsSpec = (f: NonNullable<Product["feature_cards"]>[number]): boolean => {
  const body = f.body.trim();
  return !!f.title.trim() && !!body && body.length <= 40 && !f.image_url && !/[.!?؟]$/.test(body);
};

/** A product's facts: its own attributes, else its short highlight cards.
 *  `lists` adds the ones kept in groups (a size table): too long to compare
 *  or to put on a card, and still a fact on the product's own page. */
export function productSpecs(p: Product, locale: LocaleCode, { lists = false } = {}): Spec[] {
  const own = (p.attributes ?? []).flatMap((a): Spec[] => {
    if (saysNothing(a)) return [];
    const label = attributeLabel(a, locale);
    const value = a.kind === "group_list" ? (lists ? groupsText(a, locale) : "") : attributeValueText(a, locale);
    const amount = a.kind === "range" ? { amount: { number: a.value, unit: resolveI18n(a.def.unit_i18n, locale).trim() } } : {};
    return value && label ? [{ key: a.def.key, label, value: a.kind === "boolean" ? "✓" : value, ...amount }] : [];
  });
  // The cars it fits are an answer of their own, not the facts filled in.
  if (own.some((s) => s.key !== CAR_FIT_KEY)) return own;
  const cards = (p.feature_cards ?? [])
    .filter(readsAsSpec)
    .map((f) => ({ key: f.title.trim(), label: f.title.trim(), value: f.body.trim() }));
  return [...own, ...cards];
}

const starts = (p: Product) => p.id.startsWith(EXAMPLE_PRODUCT_ID_PREFIX);

/** The look's own opening photo, only while the shop still shows example
 *  products: the day it sells its own, its own products open the page. */
export function starterPhoto(products: readonly Product[], templateId: string, name = "hero"): string {
  return products.length > 0 && products.every(starts) ? `/example-products/looks/${templateId}/${name}.webp` : "";
}

/** Orderable products with a photo, best first as the page gives them. */
export const showable = (products: readonly Product[]): Product[] =>
  products.filter((p) => p.image_url && editorialUnitsLeft(p) > 0);

/** A long shop name takes two smaller lines in the header instead of being
 *  cut: `short` is the look's own size, `long` the smaller one. */
export const nameFit = (name: string, short: string, long: string): string =>
  name.length > 15 ? `line-clamp-2 whitespace-normal !leading-[1.3] ${long}` : `truncate ${short}`;

/** Heavier than the face `nameWidth` was measured on, by this much at most. */
const HEAVY = 1.2;

/** A large title inside a TITLE_BOX. A browser too old for `cqw` keeps the
 *  size of the title's own class. */
export const TITLE_BOX = "[container-type:inline-size]";
const fits = (ems: number, size: string): { fontSize: string } => ({ fontSize: `min(${size},calc(100cqw/${(ems * HEAVY).toFixed(2)}))` });

/** `size`, or less when the title's longest word needs the room («إكسسوارات»
 *  on a phone). */
export const wholeWords = (title: string, size: string) => fits(Math.max(...title.trim().split(/\s+/).map(nameWidth)), size);
/** `size`, or less when the whole title needs the room to stand on one line. */
export const oneLine = (title: string, size: string) => fits(nameWidth(title), size);

/** An opening line covers about the same part of the screen however long the
 *  merchant writes it: past `roomy` letters its sizes are multiplied by `--k`
 *  (`--k-lg` on a computer). And its longest word stays inside its box
 *  («إكسسوارات» would run off a phone): `phone` and `wide` are how wide a
 *  word, by `wordWidth`, the box holds at the look's full size. */
export const longLine = (line: string, roomy: number, phone: number, wide: number): CSSProperties => {
  const text = line.trim();
  const byLength = Math.sqrt(roomy / Math.max(1, text.length));
  const word = Math.max(...text.split(/\s+/).map(wordWidth));
  // A word that is too wide gets a little more room than the estimate may miss by.
  const k = (box: number) => Math.min(1, byLength, word > box ? box / (word * 1.06) : 1).toFixed(3);
  return { "--k": k(phone), "--k-lg": k(wide) } as CSSProperties;
};

/** Kurdish hangs a mark under its strong r (ڕ): a tight title leaves it room,
 *  or it falls on what stands below. */
export const markRoom = (locale: LocaleCode): string => (locale === "ku" ? "!leading-[1.25] pb-[0.12em]" : "");

/** On a computer the look's grids run wider than the shared content box. */
export const WIDE_BOX = "lg:relative lg:left-1/2 lg:w-[min(92rem,calc(100vw_-_2rem))] lg:-translate-x-1/2";
