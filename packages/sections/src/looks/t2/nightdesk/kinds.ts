// What a shop sells, kind by kind: the parts of a desk. The builder on the home
// page and the row under a product's button both read them.
//
// A shop's categories say it best («كيبوردات»). Where one of them holds all sorts
// («إكسسوارات», «كيمنك»), or a product is filed under none, its own name does:
// a desk has one mouse, whatever shelf the shop's two mice stand on.
// Read on the server only: the browser never needs these words.

import { normalizeArabic, resolveI18n, type LocaleCode } from "@scheniders/shared";
import { namesAKind } from "@scheniders/shared/category-kind";
import type { ShopShelves } from "../../../_types";
import { cardName } from "../../../helpers/product-name";
import type { Product } from "../../../types";
import { shownName } from "../kit";

interface DeskPart {
  key: string;
  label: { ar: string; en: string; ku: string };
  /** How shops here write it, as the thing a name begins with. */
  names: readonly string[];
}

/** From what a desk is built round to what comes last. */
const DESK: readonly DeskPart[] = [
  { key: "pc", label: { ar: "الكيسة", en: "PC", ku: "کۆمپیوتەر" }, names: ["كيسة", "كيسات", "تجميعة", "تجميعات", "كومبيوتر", "كومبيوترات", "كمبيوتر", "حاسبة", "حاسبات", "بي سي", "pc", "desktop", "gaming tower", "کەیس", "کۆمپیوتەر"] },
  { key: "laptop", label: { ar: "اللابتوب", en: "Laptop", ku: "لاپتۆپ" }, names: ["لابتوب", "لابتوبات", "لاب توب", "حاسبة لابتوب", "حاسبة محمولة", "كومبيوتر محمول", "laptop", "notebook", "لاپتۆپ"] },
  { key: "screen", label: { ar: "الشاشة", en: "Screen", ku: "شاشە" }, names: ["شاشة", "شاشات", "مونيتر", "monitor", "screen", "شاشە"] },
  { key: "keyboard", label: { ar: "الكيبورد", en: "Keyboard", ku: "کیبۆرد" }, names: ["كيبورد", "كيبوردات", "لوحة مفاتيح", "keyboard", "کیبۆرد", "کیبورد"] },
  { key: "mouse", label: { ar: "الماوس", en: "Mouse", ku: "ماوس" }, names: ["ماوس", "ماوسات", "mouse"] },
  { key: "headset", label: { ar: "السماعة", en: "Headset", ku: "هێدسێت" }, names: ["سماعة", "سماعات", "هيدفون", "هيدسيت", "headset", "headphone", "headphones", "earbuds", "هێدسێت", "هێدفۆن"] },
  { key: "chair", label: { ar: "الكرسي", en: "Chair", ku: "کورسی" }, names: ["كرسي", "كراسي", "chair", "کورسی"] },
  { key: "desk", label: { ar: "الميز", en: "Desk", ku: "مێز" }, names: ["ميز", "ميوزة", "طاولة", "طاولات", "مكتب", "desk", "مێز"] },
  { key: "mic", label: { ar: "المايك", en: "Mic", ku: "مایک" }, names: ["مايك", "مايكات", "مايكروفون", "mic", "microphone", "مایک", "مایکرۆفۆن"] },
  { key: "controller", label: { ar: "اليدّة", en: "Controller", ku: "کۆنترۆڵەر" }, names: ["يدة", "يدات", "جويستك", "كونترولر", "controller", "gamepad", "joystick", "کۆنترۆڵەر"] },
  { key: "speaker", label: { ar: "السبيكر", en: "Speaker", ku: "سپیکەر" }, names: ["سبيكر", "سبيكرات", "سماعة خارجية", "speaker", "speakers", "سپیکەر"] },
  { key: "camera", label: { ar: "الكاميرا", en: "Camera", ku: "کامێرا" }, names: ["كاميرا", "كاميرات", "ويب كام", "webcam", "camera", "کامێرا"] },
  { key: "pad", label: { ar: "الباد", en: "Mouse pad", ku: "پاد" }, names: ["باد", "بادات", "ماوس باد", "قاعدة ماوس", "mouse pad", "mousepad", "desk mat"] },
];

/** Makers that shops here write in Arabic letters before the thing itself. */
const MAKERS = "ريزر لوجيتك لوجتيك هايبركس هايبر كورسير ستيل سيريس ردراكون فانتك ايسوس اسوس ام اس اي سوني سامسونج ال جي ديل ايسر لينوفو اتش بي";

const wordsOf = (name: string): string[] =>
  normalizeArabic(name)
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((word) => word.replace(/^ال(?=..)/, ""));
/** The longest first: «ماوس باد» is no «ماوس». */
const NAMES = DESK.flatMap((part) => part.names.map((name) => ({ part, words: wordsOf(name) }))).sort((a, b) => b.words.length - a.words.length);
const makers = new Set(wordsOf(MAKERS));

const standsAt = (words: readonly string[], at: number): DeskPart | undefined =>
  // A Kurdish name ties what follows with an ی («ماوسی کیمینگ»).
  NAMES.find((name) => name.words.every((word, i) => words[at + i] === word || words[at + i] === `${word}ي`))?.part;

/** The part of a desk a product is, told by its name; none when that does not
 *  say it. An Arabic name begins with the thing: «حامل سماعة» holds a headset,
 *  it is none. An English one has it further on ("Pro gaming mouse"). */
export function deskPart(p: Pick<Product, "name" | "display_name">): DeskPart | undefined {
  const words = wordsOf(cardName(p));
  const arabic = words.findIndex((word) => /[\u0600-\u06ff]/.test(word) && !makers.has(word));
  if (arabic >= 0) return standsAt(words, arabic);
  const found = words.flatMap((_, at) => standsAt(words, at) ?? []);
  // "PC gaming headset": what it is for stands before what it is.
  return found.find((part) => part.key !== "pc") ?? found[0];
}

export interface Kind {
  key: string;
  label: string;
  /** The field a merchant wrote its name in; none for the shop's own. */
  field?: string;
  products: Product[];
}

/** A product filed under two kinds («كيمنك» and «شاشات») is one part of the
 *  desk, never counted twice: it stands under the smaller of them. */
export function onceEach(kinds: readonly Kind[]): Kind[] {
  const home = new Map<string, string>();
  for (const { key, products } of [...kinds].sort((a, b) => a.products.length - b.products.length)) {
    for (const p of products) if (!home.has(p.id)) home.set(p.id, key);
  }
  return kinds.map((kind) => ({ ...kind, products: kind.products.filter((p) => home.get(p.id) === kind.key) })).filter((kind) => kind.label !== "" && kind.products.length > 0);
}

export const inCategory = (pool: readonly Product[], id: string, { category_product_ids: members = {} }: ShopShelves): Product[] =>
  pool.filter((p) => p.category_id === id || members[id]?.includes(p.id));

/** The shop's first product for each of these parts of a desk: the first whose
 *  name says it, else the first of a category named like it. */
export function firstOf<Key extends string>(keys: readonly Key[], pool: readonly Product[], shelves: ShopShelves): { key: Key; product: Product }[] {
  const named = shelves.categories.map((c) => ({ id: c.id, part: deskPart({ name: c.name })?.key }));
  return keys.flatMap((key) => {
    const product =
      pool.find((p) => deskPart(p)?.key === key) ??
      named.filter((c) => c.part === key).flatMap((c) => inCategory(pool, c.id, shelves)).find((p) => !deskPart(p));
    return product ? [{ key, product }] : [];
  });
}

/** The shop's own kinds out of `pool`: the parts of a desk in their order, then
 *  what else it sells. A product nothing is known of is a kind by itself. */
export function shopKinds(pool: readonly Product[], shelves: ShopShelves, locale: LocaleCode): Kind[] {
  const partsIn = (products: readonly Product[]) => [...new Set(products.flatMap((p) => deskPart(p) ?? []))];
  const kinds = onceEach(shelves.categories.filter((c) => namesAKind(c.name)).map((c) => ({ key: c.id, label: c.name, products: inCategory(pool, c.id, shelves) })))
    // A category that holds two parts of a desk is the name of neither.
    .filter((kind) => partsIn(kind.products).length < 2);
  const parts = new Map<Kind, DeskPart | undefined>(kinds.map((kind) => [kind, partsIn(kind.products)[0]]));
  const filed = new Set(kinds.flatMap((kind) => kind.products));
  for (const p of pool.filter((one) => !filed.has(one))) {
    const part = deskPart(p);
    const same = part && kinds.find((kind) => parts.get(kind) === part);
    if (same) {
      same.products.push(p);
      continue;
    }
    const kind: Kind = part ? { key: `desk-${part.key}`, label: resolveI18n(part.label, locale), products: [p] } : { key: p.id, label: shownName(p), products: [p] };
    kinds.push(kind);
    parts.set(kind, part);
  }
  const place = (kind: Kind) => {
    const part = parts.get(kind);
    return part ? DESK.indexOf(part) : DESK.length;
  };
  return kinds.sort((a, b) => place(a) - place(b));
}
