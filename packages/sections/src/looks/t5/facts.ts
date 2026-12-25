// What the t5 scenes read off the shop's own products: the width of a watch
// case, the numbers inside a pair of glasses, the weight of a bag or a plate.
// A merchant writes them as a fact on the product or in its name; a product
// without them is never guessed at. Server-safe.

import type { LocaleCode } from "@scheniders/shared";
import type { SectionRenderContext } from "../../_types";
import type { Product } from "../../types";
import { formatPrice } from "../../helpers/format";
import { cardName } from "../../helpers/product-name";
import { unitsLeft } from "../../helpers/stock";
import { latinDigits, productSpecs } from "../t2/kit";
import { productHref } from "../t3/shared";

/** A product small enough to stand inside a scene. */
export interface Choice {
  id: string;
  href: string;
  title: string;
  price: string;
  image: string | null;
}

export const choiceOf = (p: Product, locale: LocaleCode): Choice => ({
  id: p.id,
  href: productHref(p),
  title: cardName(p),
  price: formatPrice(p.price, locale),
  image: p.image_url ?? null,
});

/** The unit beside a weight. */
export const KILO: Record<LocaleCode, string> = { ar: "كغم", en: "kg", ku: "کگم" };

const MM = "(?:mm|ملليمتر|مليمتر|ملم|مم|میلیمەتر)";
const KG = "(?:kg|kilo|كيلوغرام|كيلو|كغم|كغ|کگم|کیلۆ|کیلو)";

const GRAM = "(?:غرام|غم|گرام|grams?|g\\b)";

const amountWith = (unit: string) => new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*${unit}`, "i");
const AMOUNT = { mm: amountWith(MM), kg: amountWith(KG), gram: amountWith(GRAM) } as const;

/** «ساعة 40 ملم» → 40. */
function amountIn(text: string, unit: keyof typeof AMOUNT): number | null {
  const found = AMOUNT[unit].exec(latinDigits(text))?.[1];
  return found ? Number(found.replace(",", ".")) : null;
}

const bareNumber = (text: string): number | null => {
  const plain = latinDigits(text).trim();
  return /^\d+(?:\.\d+)?$/.test(plain) ? Number(plain) : null;
};

const within = (n: number | null, low: number, high: number): n is number => n !== null && n >= low && n <= high;

const CASE = /قطر|علبة|حجم|قياس|case|diameter|size|قەبارە|تیرە/i;
/** Millimetres on a watch that are not its case. */
const NOT_CASE = /سير|سوار|حزام|سمك|سماكة|strap|band|lug|thick|قایش|ئەستوور/i;

/** Width of a watch's case in whole millimetres. */
export function caseWidth(p: Product, locale: LocaleCode): number | null {
  for (const { label, value } of productSpecs(p, locale)) {
    if (NOT_CASE.test(label)) continue;
    const mm = amountIn(value, "mm") ?? (CASE.test(label) ? bareNumber(value) : null);
    if (within(mm, 18, 60)) return Math.round(mm);
  }
  const named = amountIn(p.name, "mm");
  return within(named, 18, 60) ? Math.round(named) : null;
}

/** Lens, bridge and arm, as they are printed inside the arm: «52-18-145». */
export interface FrameNumbers {
  lens: number;
  bridge?: number;
  arm?: number;
}

const PRINTED = /(\d{2})\s*[^\d\s]?\s*(\d{2})\s*[^\d\s]?\s*(\d{3})/;
const LENS = /عدسة|lens|هاوێنە/i;

export function frameNumbers(p: Product, locale: LocaleCode): FrameNumbers | null {
  const specs = productSpecs(p, locale);
  for (const text of [...specs.map((s) => s.value), p.name]) {
    const [, lens, bridge, arm] = (PRINTED.exec(latinDigits(text)) ?? []).map(Number);
    if (lens !== undefined && within(lens, 35, 80) && within(bridge ?? null, 10, 30)) return { lens, bridge, arm };
  }
  for (const { label, value } of specs) {
    const mm = LENS.test(label) ? (amountIn(value, "mm") ?? bareNumber(value)) : null;
    if (within(mm, 35, 80)) return { lens: Math.round(mm) };
  }
  return null;
}

function weightIn(text: string): number | null {
  const kilos = amountIn(text, "kg") ?? (amountIn(text, "gram") ?? 0) / 1000;
  return within(kilos, 0.05, 400) ? kilos : null;
}

/** What one of it weighs, in kilos: a plate, a dumbbell, a bag of food. */
export function kilosOf(p: Product, locale: LocaleCode): number | null {
  for (const text of [...productSpecs(p, locale).map((s) => s.value), p.name]) {
    const kilos = weightIn(text);
    if (kilos !== null) return kilos;
  }
  return null;
}

/** The weights it is sold in, each at its own price. */
export function weightsOf(p: Product, locale: LocaleCode): { kilos: number; price: number }[] {
  const sizes = (p.variant_summary ?? p.variants ?? []).flatMap((row) => {
    const kilos = weightIn([row.name, ...Object.values(row.option_values ?? {})].join(" "));
    return kilos === null ? [] : [{ kilos, price: row.price ?? p.price }];
  });
  const own = sizes.length === 0 ? kilosOf(p, locale) : null;
  return own === null ? sizes : [{ kilos: own, price: p.price }];
}

/** Whether the shop calls it one of these words, in its name or its line. */
export const isCalled = (p: Product, words: RegExp): boolean =>
  words.test([p.name, p.display_name, p.short_description].filter(Boolean).join(" "));

/** The merchant's picks in their order; while none is made, everything a
 *  shopper can buy that shows a photo. */
export function pickedOrAll(ids: readonly string[], ctx: Pick<SectionRenderContext, "products">): Product[] {
  const byId = new Map(ctx.products.map((p) => [p.id, p]));
  const picked = ids.map((id) => byId.get(id)).filter((p): p is Product => p !== undefined);
  return picked.length > 0 ? picked : ctx.products.filter((p) => p.image_url && unitsLeft(p) > 0);
}
