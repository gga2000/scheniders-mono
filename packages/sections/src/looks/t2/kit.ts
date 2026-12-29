// Shared by the five t2 looks (phones, gaming, appliances, car, tools): the
// short shopper lines, stock and price reading, and the starter photo rule.
// Server-safe: no hooks, no "use client".

import type { CSSProperties } from "react";
import { CAR_FIT_KEY, resolveI18n, WORKS_ON_KEY, type LocaleCode, type ResolvedProductAttribute } from "@scheniders/shared";
import type { Product } from "../../types";
import { editorialUnitsLeft } from "../../helpers/editorial-card";
import { discountPercent } from "../../helpers/format";
import { attributeLabel, attributeValueText } from "../../helpers/key-spec";
import { lineWidths, nameWidth, wordsOf, wordWidth } from "../../helpers/name-width";
import { cardName, keepUnits } from "../../helpers/product-name";
import { readsRtl } from "../../helpers/reading";
import { productAxes, type ColourChoice } from "../../helpers/variant-axes";
import { isCutOut } from "./pic";

const STRINGS = {
  add: { ar: "ضيف للسلة", en: "Add to cart", ku: "بخە ناو سەبەتە" },
  add_short: { ar: "ضيف", en: "Add", ku: "زیادکە" },
  add_named: { ar: "ضيف {name} للسلة", en: "Add {name} to cart", ku: "{name} بخە ناو سەبەتە" },
  options: { ar: "اختار", en: "Choose", ku: "هەڵبژێرە" },
  open: { ar: "شوفه", en: "View", ku: "ببینە" },
  more: { ar: "زيد", en: "More", ku: "زیاتر" },
  less: { ar: "نقّص", en: "Less", ku: "کەمتر" },
  count_in_cart: { ar: "{n} بالسلة، غيّر العدد", en: "{n} in the cart, change it", ku: "{n} لە سەبەتەدایە، ژمارەکە بگۆڕە" },
  in_cart: { ar: "بالسلة", en: "In your cart", ku: "لە سەبەتەدایە" },
  sold_out: { ar: "خلص", en: "Sold out", ku: "نەماوە" },
  left: { ar: "باقي {n}", en: "{n} left", ku: "{n} ماوە" },
  cart: { ar: "السلة", en: "Cart", ku: "سەبەتە" },
  menu: { ar: "القائمة", en: "Menu", ku: "مێنیو" },
  close: { ar: "سدّ", en: "Close", ku: "دابخە" },
  search: { ar: "دوّر", en: "Search", ku: "بگەڕێ" },
  sections: { ar: "الأقسام", en: "Sections", ku: "بەشەکان" },
  all: { ar: "كل المنتجات", en: "All products", ku: "هەموو بەرهەمەکان" },
  see_all: { ar: "شوف الكل", en: "See all", ku: "هەمووی ببینە" },
  home: { ar: "الرئيسية", en: "Home", ku: "سەرەکی" },
  whatsapp: { ar: "واتساب", en: "WhatsApp", ku: "واتسئاپ" },
  call: { ar: "اتصل بينا", en: "Call us", ku: "پەیوەندیمان پێوە بکە" },
  cod: { ar: "الدفع كاش عند الاستلام", en: "Cash on delivery", ku: "پارەدان بە کاش لە کاتی وەرگرتن" },
  next: { ar: "التالي", en: "Next", ku: "دواتر" },
  previous: { ar: "السابق", en: "Previous", ku: "پێشوو" },
  slide: { ar: "الصورة {n}", en: "Photo {n}", ku: "وێنەی {n}" },
  torch_on: { ar: "شغّل الفلاش", en: "Turn the flash on", ku: "فلاشەکە هەڵکە" },
  torch_off: { ar: "طفّي الفلاش", en: "Turn the flash off", ku: "فلاشەکە بکوژێنەوە" },
  light_colour: { ar: "غيّر لون الضوة", en: "Change the light", ku: "ڕەنگی ڕووناکی بگۆڕە" },
  fridge_open: { ar: "افتح الثلاجة", en: "Open the fridge", ku: "بەفرگرەکە بکەرەوە" },
  fridge_shut: { ar: "سدّ الثلاجة", en: "Close the fridge", ku: "بەفرگرەکە دابخە" },
  lights_on: { ar: "شغّل لايتات السيارة", en: "Turn the car's lights on", ku: "چرای ئۆتۆمبێلەکە داگیرسێنە" },
  lights_off: { ar: "طفّي لايتات السيارة", en: "Turn the car's lights off", ku: "چرای ئۆتۆمبێلەکە بکوژێنەوە" },
  torch_move: { ar: "حرّك الضوة بإصبعك", en: "Move the light with your finger", ku: "ڕووناکییەکە بە پەنجەت بجوڵێنە" },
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

/** A button in the main colour on a panel filled with ink. In a shop whose main
 *  colour is as good as its ink (black) it is the other way round, or nobody
 *  would find it there. */
export const BUTTON_ON_INK = "bg-[color:var(--bk-button-on-ink)] text-[color:var(--bk-words-on-ink-button)]";
/** Quiet words on a panel filled with ink, in one solid colour: see-through
 *  Arabic shows a spot at every joint, where two letters overlap. */
export const QUIET_ON_INK = "text-[color:color-mix(in_srgb,var(--bk-surface)_68%,var(--bk-ink))]";

export const productHref = (p: Pick<Product, "slug" | "id">): string =>
  `/products/${encodeURIComponent(p.slug ?? p.id)}`;

export interface CardFacts {
  name: string;
  /** More letters than the few large lines of a wide tile hold. */
  long: boolean;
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

/** A product's name as the look writes it: a number never parts from its unit. */
export const shownName = (product: Product): string => keepUnits(cardName(product));

export function cardFacts(product: Product, lowAt?: number): CardFacts {
  const left = editorialUnitsLeft(product);
  const soldOut = left <= 0;
  const name = shownName(product);
  return {
    name,
    long: name.length > 32,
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

/** «5000 mAh» → 5000 and its unit; null when it is not one amount. */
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
  // The cars it fits and what it works on are answers of their own, not the facts filled in.
  if (own.some((s) => s.key !== CAR_FIT_KEY && s.key !== WORKS_ON_KEY)) return own;
  const cards = (p.feature_cards ?? [])
    .filter(readsAsSpec)
    .map((f) => ({ key: f.title.trim(), label: f.title.trim(), value: f.body.trim() }));
  return [...own, ...cards];
}

/** The look's own opening photo, only while the shop still shows example
 *  products: the day it sells its own, its own products open the page. An
 *  example is told by its photo, as in a preview shop it has an id like any
 *  product's. */
export function starterPhoto(products: readonly Product[], templateId: string, name = "hero"): string {
  return products.length > 0 && products.every((p) => isCutOut(p.image_url)) ? `/example-products/looks/${templateId}/${name}.webp` : "";
}

/** Orderable products with a photo, best first as the page gives them. */
export const showable = (products: readonly Product[]): Product[] =>
  products.filter((p) => p.image_url && editorialUnitsLeft(p) > 0);

/** Heavier than the face `nameWidth` was measured on, by this much at most; more
 *  in a wider title face of the shop's choosing. */
const HEAVY = "max(1.2,var(--bk-display-wide,1.2))";

/** A large title inside a TITLE_BOX. A browser too old for `cqw` keeps the
 *  size of the title's own class. */
export const TITLE_BOX = "[container-type:inline-size]";

/** `size`, or less when the title's longest word needs the room («إكسسوارات»
 *  on a phone). */
export const wholeWords = (title: string, size: string): { fontSize: string } => {
  const longest = Math.max(...wordsOf(title).map(nameWidth));
  return { fontSize: `min(${size},calc(100cqw/(${longest}*${HEAVY})))` };
};

/** A line that breaks after its comma, «منتجات مختارة، / تدفع لما تستلم», and
 *  not inside a phrase of it, unless that one is longer than a phone's row (12
 *  ems). In one piece of text: one cut into parts cannot be typed on in the
 *  editor's preview. */
export const keepPhrases = (line: string): string =>
  line
    .trim()
    .split(/([،,]\s+)/)
    .map((part, i) => {
      const whole = part.replace(/\s+/g, "\u00a0");
      return i % 2 === 1 || wordWidth(whole) > 12 ? part : whole;
    })
    .join("");

/** One of a list's `names`, all in one size: `size`, or less when the longest of
 *  them needs the room to stand on one line. Under `least` pixels a name takes a
 *  second line instead, and only its longest word has to fit. */
export const oneSize = (names: readonly string[], name: string, size: string, least: number): { fontSize: string } => {
  const longest = Math.max(nameWidth(name), ...names.map(nameWidth));
  const word = Math.max(...wordsOf(name).map(nameWidth));
  return { fontSize: `min(max(${least}px,min(${size},calc(100cqw/(${longest}*${HEAVY})))),calc(100cqw/(${word}*${HEAVY})))` };
};

/** An opening line covers about the same part of the screen however long the
 *  merchant writes it: past `roomy` letters its sizes are multiplied by `--k`
 *  (`--k-lg` on a computer). And its longest word stays inside its box
 *  («إكسسوارات» would run off a phone): `phone` and `wide` are how wide a
 *  word, by `wordWidth`, the box holds at the look's full size; without `wide`
 *  the look sizes it another way on a computer. A title face wider than the
 *  look's own (`--t2-own`) is set as much smaller. */
export const longLine = (line: string, roomy: number, phone: number, wide?: number): CSSProperties => {
  const text = line.trim();
  const byLength = Math.sqrt(roomy / Math.max(1, text.length));
  const word = Math.max(...wordsOf(text).map(wordWidth));
  // A word that is too wide gets a little more room than the estimate may miss by.
  const k = (box: number) => `calc(${Math.min(1, byLength, word > box ? box / (word * 1.06) : 1).toFixed(3)}*min(1,var(--t2-own,var(--bk-display-wide,1))/var(--bk-display-wide,1)))`;
  return { "--k": k(phone), ...(wide !== undefined && { "--k-lg": k(wide) }) } as CSSProperties;
};

/** How close the lines of a big title may stand in a face that is not the look's
 *  own (page-skin.ts); 0 in its own. A section on the page of another look goes
 *  by the face alone. */
const OTHER_FACE_LEAD = "var(--t2-lead,var(--bk-display-leading,0))";

const MOST_LINES = 5;
const eachLine = Array.from({ length: MOST_LINES }, (_, i) => i + 1);
const linesOf = (title: string) => Object.fromEntries(lineWidths(title, MOST_LINES).map((ems, i) => [`--l${i + 1}`, ems]));
/** Dots under a word and dots over the one on the next line need room between
 *  them («الكمبيوتر» over «شي»). A line without them stands closer. */
const DOTS_UNDER = /[بپيچجإ]/;
const DOTS_OVER = /[تثنشخغفقضظأآئؤ]/;
function lead(title: string, locale: LocaleCode, closest: number, dotted: number): number {
  if (locale === "ku") return 1.25;
  const words = wordsOf(title);
  const under = words.findIndex((w) => DOTS_UNDER.test(w));
  return under >= 0 && words.slice(under + 1).some((w) => DOTS_OVER.test(w)) ? dotted : closest;
}
/** An Arabic letter stands a little inside its line. At the size of an opening's
 *  title that is a gap beside the words over and under it: by how much of its
 *  size the title can move out, whichever of its words begins a line. */
const STEMS = /^[اأإل]/;
const NARROW_GAP = /^[بدذرزسشصضطظعغفقمنهو]/;
const movesOut = (title: string): number => Math.min(0.06, ...wordsOf(title).map((w) => (STEMS.test(w) ? 0.06 : NARROW_GAP.test(w) ? 0.03 : 0)));

/** A title as large as its box lets it be, on as many lines as that takes: the
 *  words' part of it, with FILLS_BOX in the look's CSS. A title face with deep
 *  letters says how close its lines may stand with `closest` (with `dotted` when
 *  dots meet between them); in another face of the shop's choosing they keep the
 *  room that one needs. Where the title stands on the page's text line, the
 *  look's CSS moves it out by --out. */
export const fillsBox = (title: string, locale: LocaleCode, closest = 1.04, dotted = 1.2): CSSProperties =>
  ({ "--lead": `max(${lead(title, locale, closest, dotted)},${OTHER_FACE_LEAD})`, "--out": `-${movesOut(title)}em`, ...linesOf(title) }) as CSSProperties;
/** The font size: --tw and --th are the box, --lead the title's line height and
 *  --hang, where something stands right under it, how far a hamza or two dots
 *  come down out of the last line. How wide the words stand in the shop's title
 *  face, the store says itself. */
export const FILLS_BOX = `max(${eachLine.map((n) => `min(var(--tw)/(var(--l${n})*var(--bk-display-wide,1.15)),var(--th)/(${n}*var(--lead) + var(--hang,0)))`).join(",")})`;

/** The shop's own name, never cut with an ellipsis and never broken inside a
 *  word: `--one` large where that fits, else as large as its room allows, on as
 *  many lines as it takes. The look says the room: `--room` wide, less what a
 *  logo or a full basket takes of it, and `--th` tall. */
export const WHOLE_NAME = "[--lead:1.3] -my-[.3em] line-clamp-4 text-balance py-[.3em] font-bk-display leading-[var(--lead)]";
export const wholeName = (name: string, less = 0): CSSProperties =>
  ({
    ...linesOf(name),
    // The last twentieth stays free: the width of a word is an estimate.
    "--tw": `calc((var(--room) - ${less}px)*.95)`,
    maxWidth: `calc(var(--room) - ${less}px)`,
    fontSize: `max(11px,min(var(--one),${FILLS_BOX}))`,
  }) as CSSProperties;

/** A bar's links on a computer, on one line. A link without room for it goes
 *  under that line, out of sight: a shop's own long names never push the cart
 *  off the screen. */
export const ONE_LINE_OF_LINKS = "-mx-1 hidden h-12 min-w-0 flex-wrap gap-x-8 overflow-hidden px-1 lg:flex";

/** Whether a list of categories says how many products each holds: not while one
 *  holds a single product, for a row of ones only makes a young shop look empty. */
export const worthCounting = (categories: readonly { count: number | null }[]): boolean => categories.every((c) => c.count !== 1);

/** Kurdish hangs a mark under its strong r (ڕ), .55em under the line the letters
 *  stand on: a tight title leaves it room, or it falls on what stands below. */
export const markRoom = (locale: LocaleCode): string => (locale === "ku" ? "!leading-[1.25] pb-[0.3em]" : "");

/** On a computer the look's grids run wider than the shared content box. */
export const WIDE_BOX = "lg:relative lg:left-1/2 lg:w-[min(92rem,calc(100vw_-_2rem))] lg:-translate-x-1/2";
/** A heading in it stands where the page's other words begin (40px from the edge of a 96rem page). */
export const WORDS_EDGE = "lg:px-[clamp(8px,calc(40px_-_(100vw_-_92rem)/2),24px)]";
