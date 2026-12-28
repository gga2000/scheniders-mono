// Which phones a shop's covers are sold for. A cover shop writes them as the
// options of a cover («iPhone 15», «13 برو», «A56») or in its name («كفر ايفون
// 15 برو ماكس شفاف»). Both are read, and a phone that is written two ways
// counts once. A cover is for the phones it names and no others: what fits a
// 15 Pro Max never stands under the 15.

import { normalizeArabic } from "@scheniders/shared";
import type { Product } from "../../../types";

export interface Model {
  maker: string;
  /** The part people say: «15», «S25», «A56». */
  number: string;
  /** What stands before or after it: «Pro Max», «Ultra», «Note». */
  kind: string;
  /** «Redmi Note 14 Pro». */
  name: string;
}

/** Who makes it, in the letters `normalizeArabic` leaves. Of two that stand
 *  together the last is the one people use: a «Xiaomi Redmi» is a Redmi. */
const MAKERS: readonly [maker: string, words: RegExp][] = [
  ["iPhone", /i ?phone|اي ?ف[وۆ]ن/g],
  ["Galaxy", /samsung|galaxy|سامس[وۆ]ن[گجغك]|[گجكغ]ا?لا?كسي/g],
  ["Xiaomi", /xiaomi|شيا?ومي|شاومي/g],
  ["Redmi", /redmi|ر[يێ]دمي/g],
  ["Poco", /poco|ب[وۆ]ك[وۆ]/g],
  ["Huawei", /huawei|هواوي/g],
  ["Honor", /honou?r|هونو?ر|اونر/g],
  ["Oppo", /oppo|اوب[وۆ]/g],
  ["Vivo", /vivo|[فڤ]ي[فڤ]و/g],
  ["Realme", /realme|ريل ?مي/g],
  ["Infinix", /infinix|انفي?ني?كس/g],
  ["Tecno", /techno(?!log)|tecno|تي?كنو(?!لوج)/g],
  ["Itel", /itel|ايتل/g],
  ["Nokia", /nokia|نوكيا/g],
  ["OnePlus", /one ?plus|ون ?بلس/g],
  ["Pixel", /google|pixel|بي?كسل/g],
  ["Nothing", /nothing/g],
];
const MAKER_NAMES = new Set(MAKERS.map(([maker]) => maker));

/** The words of a phone's name besides its number. The first list stands
 *  before the number, the second after it, each in this order. */
const BEFORE = ["Z", "Fold", "Flip", "Note", "Hot", "Smart", "Spark", "Camon", "Pova", "Nova", "Mate", "Magic", "Reno"];
const AFTER = ["Pro", "Max", "Ultra", "Plus", "Mini", "Air", "Lite", "Edge", "FE"];
const WORDS = new Map<string, readonly string[]>([
  ...[...BEFORE, ...AFTER].map((word) => [word.toLowerCase(), [word]] as const),
  ["promax", ["Pro", "Max"]],
  ["بروماكس", ["Pro", "Max"]],
  ["برو", ["Pro"]],
  ["پرۆ", ["Pro"]],
  ["ماكس", ["Max"]],
  ["الترا", ["Ultra"]],
  ["اولترا", ["Ultra"]],
  ["بلس", ["Plus"]],
  ["ميني", ["Mini"]],
  ["اير", ["Air"]],
  ["لايت", ["Lite"]],
  ["ايدج", ["Edge"]],
  ["نوت", ["Note"]],
  ["زد", ["Z"]],
  ["فولد", ["Fold"]],
  ["فليب", ["Flip"]],
  ["هوت", ["Hot"]],
  ["سمارت", ["Smart"]],
  ["سبارك", ["Spark"]],
  ["كامون", ["Camon"]],
  ["نوفا", ["Nova"]],
  ["ميت", ["Mate"]],
  ["ماجيك", ["Magic"]],
  ["رينو", ["Reno"]],
  // Says nothing about which cover fits.
  ["5g", []],
  ["4g", []],
]);
/** Latin letters and English numbers said in Arabic: «اس 24», «اي 55», «اكس ار», «13 سي», «سفن بلس». */
const SPELLED: Record<string, string> = { اس: "s", اي: "a", ايه: "a", ام: "m", اكس: "x", ار: "r", سي: "c", سفن: "7", ايت: "8" };

const NUMBER = /^[a-z]{0,2}\d{1,3}[a-ceistx]?$|^x[sr]?$|^se$/;
/** A number before one of these is how much, not which. */
const UNIT = /^(?:w|watt|k|mah|gb|tb|m|cm|mm|in|inch|pcs?|pieces?|واط|وات|متر|سم|ملم|امبير|الف|كيكا|انج|في|ب|قطع|قطعه|حبه|حبات|شهر|اشهر|يوم)$/;
/** What is no phone, whoever makes it: «Galaxy Tab S9», «Redmi Buds 5». */
const OTHER = /^(?:tab|pad|ipad|watch|band|buds|airpods|تاب|باد|ايباد|ساعه|بودز|ايربودز?)$/;
/** What joins two phones in a list. */
const AND = "/";

/** A text as words: makers and kinds in one spelling, numbers on their own. */
function wordsOf(text: string): string[] {
  const makers = MAKERS.reduce((s, [maker, words]) => s.replace(words, ` ${maker} `), normalizeArabic(text.replace(/[،؛]/g, AND)).replace(/(\d)\+/g, "$1 plus "));
  return makers
    .replace(/(\d)(?=promax|pro|max|plus|ultra|mini|air|lite|fe)/g, "$1 ")
    .replace(/(note|fold|flip|hot|reno|nova|mate|magic)(?=\d)/g, "$1 ")
    .replace(/(\d)(?=[\u0600-\u06ff])/g, "$1 ")
    .replace(/([\u0600-\u06ff])(?=\d)/g, "$1 ")
    .replace(/(^|\s)(?:و|او|and|or)(?=\s)/g, `$1${AND}`)
    .replace(/[^\p{L}\p{N}.\s]+/gu, ` ${AND} `)
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => SPELLED[word] ?? word)
    .join(" ")
    .replace(/(^| )x ([sr])(?= |$)/g, "$1x$2")
    .replace(/(^| )([a-z]) (?=\d)/g, "$1$2")
    .replace(/(\d) ([acest])(?= |$)/g, "$1$2")
    .split(" ");
}

interface Said {
  maker: string | null;
  number: string;
  words: string[];
}

/** Who makes a phone that stands in the text without its maker: only where
 *  one maker's phones are called that. */
function guess({ number, words }: Said): string | null {
  if (/^[as]\d\d$/.test(number) || words.includes("Fold") || words.includes("Flip")) return "Galaxy";
  // «XS» alone is a size.
  if (number === "xr" || (/^(?:1\d|xs)$/.test(number) && words.includes("Max"))) return "iPhone";
  return words.includes("Note") && /^1[1-5]$/.test(number) ? "Redmi" : null;
}

function modelOf(said: Said): Model | null {
  const maker = said.maker ?? guess(said);
  if (maker === null) return null;
  const words = new Set(said.words);
  let number = said.number;
  if (maker === "iPhone") {
    const digits = Number.parseInt(number, 10);
    if (digits < 5 || digits > 30) return null;
    // Nobody makes a «13 Max»: it is what people call the Pro Max.
    if (digits > 10 && words.has("Max")) words.add("Pro");
  }
  if (words.has("Fold") || words.has("Flip")) words.add("Z");
  if (maker === "Galaxy" && /^\d+$/.test(number) && !words.has("Z") && !words.has("Note")) {
    // «سامسونج 24 الترا» is an S24.
    if (!/^2\d$/.test(number) || words.size === 0) return null;
    number = `s${number}`;
  }
  // «16e» and «6s» keep their small letter.
  if (maker !== "iPhone" || !/^\d/.test(number)) number = number.length > 2 && /^[a-z]+$/.test(number) ? `${number[0].toUpperCase()}${number.slice(1)}` : number.toUpperCase();
  const before = BEFORE.filter((word) => words.has(word));
  const after = AFTER.filter((word) => words.has(word));
  return { maker, number, kind: [...before, ...after].join(" "), name: [maker, ...before, number, ...after].join(" ") };
}

/** The phones a text names, in its order. `known` is who makes them where the
 *  text itself does not say. */
export function phonesIn(text: string, known: string | null = null): Model[] {
  const words = wordsOf(text);
  const found = walk(words, known);
  // «15 برو ايفون»: the maker stands behind its phones.
  return found.length > 0 || known !== null ? found : walk(words, words.findLast((word) => MAKER_NAMES.has(word)) ?? null);
}

function walk(words: readonly string[], known: string | null): Model[] {
  const said: Said[] = [];
  let maker = known;
  /** The phone a «Pro» here belongs to. */
  let open: Said | null = null;
  /** Kinds that still wait for their number. */
  let waiting: string[] = [];
  /** The number of a phone may come: its maker was just named, or the list of phones goes on. */
  let expects = known !== null;
  /** Not after «Tab» or «Watch». */
  let phone = true;

  const close = () => {
    const last = said.at(-1);
    // «15 برو / برو ماكس»: the second is a 15 too.
    if (last && waiting.length > 0 && waiting.every((word) => AFTER.includes(word))) said.push({ ...last, words: waiting });
    else if (maker === "iPhone" && expects && waiting.join() === "Air") said.push({ maker, number: "air", words: [] });
    open = null;
    waiting = [];
  };

  words.forEach((word, i) => {
    if (MAKER_NAMES.has(word) || OTHER.test(word)) {
      close();
      phone = MAKER_NAMES.has(word);
      maker = phone ? word : null;
      expects = phone;
      return;
    }
    const kinds = WORDS.get(word);
    if (kinds) {
      (open?.words ?? waiting).push(...kinds);
    } else if (word === AND) {
      close();
    } else if (phone && NUMBER.test(word) && !UNIT.test(words[i + 1] ?? "") && (maker === null || expects)) {
      open = { maker, number: word, words: waiting };
      said.push(open);
      waiting = [];
    } else {
      close();
      // After its phone, another word ends the list: «15 مع 2 زجاجة».
      if (said.some((s) => s.maker === maker)) expects = false;
    }
  });
  close();

  const models = new Map<string, Model>();
  for (const s of said) {
    const model = modelOf(s);
    if (model && !models.has(model.name)) models.set(model.name, model);
  }
  return [...models.values()];
}

const makerIn = (text: string): string | null => wordsOf(text).findLast((word) => MAKER_NAMES.has(word)) ?? null;

const PHONE_OPTION = /موبايل|موديل|جهاز|تلفون|هاتف|model|phone|device|مۆبایل/i;

/** The phones one cover is for: the ones it is sold in and that can still be
 *  had, or where its options say nothing of phones, the ones in its name. */
export function phonesFor(p: Product, read: typeof phonesIn = phonesIn): Model[] {
  let listed = false;
  const sold = (p.options ?? []).flatMap((o) => {
    const first = read(o.values.join(AND))[0];
    if (!first && !PHONE_OPTION.test(o.name) && !makerIn(o.name)) return [];
    const maker = makerIn(o.name) ?? first?.maker ?? makerIn(p.name);
    return o.values.flatMap((value) => {
      const phones = read(value, maker);
      if (phones.length > 0) listed = true;
      return !p.variant_summary || p.variant_summary.some((row) => row.available > 0 && row.option_values?.[o.name] === value) ? phones : [];
    });
  });
  return listed ? sold : read(p.name);
}

export interface Fit {
  model: Model;
  products: Product[];
}

/** Every phone the products are sold for, up to `limit`: the shop's own list
 *  first and in its order, then the best covered. */
export function phonesOf(products: readonly Product[], named: readonly string[], limit: number): Fit[] {
  const known = new Map<string, Model[]>();
  // Forty covers are sold in the same ten phones: each is read once.
  const read = (text: string, maker: string | null = null) => {
    const key = `${maker}|${text}`;
    const models = known.get(key) ?? phonesIn(text, maker);
    known.set(key, models);
    return models;
  };
  const all = new Map<string, Fit>();
  const at = (model: Model) => {
    const fit = all.get(model.name) ?? { model, products: [] };
    all.set(model.name, fit);
    return fit;
  };
  for (const p of products) {
    for (const model of phonesFor(p, read)) {
      const fit = at(model);
      if (!fit.products.includes(p)) fit.products.push(p);
    }
  }
  const own = new Set(
    named.flatMap((name) => {
      const models = read(name);
      return models.length > 0 ? models : read(name, "iPhone");
    }).map(at),
  );
  const rest = [...all.values()].filter((fit) => !own.has(fit)).sort((a, b) => b.products.length - a.products.length);
  const list = [...own, ...rest];
  // Where not every phone has room, one with nothing for it makes way.
  for (let i = list.length - 1; i >= 0 && list.length > limit; i -= 1) if (list[i].products.length === 0) list.splice(i, 1);
  return list.slice(0, limit);
}
