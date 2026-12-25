// =====================================================================
// Which cars a product fits
// =====================================================================
// A car shop writes it on the product (the detail with the key CAR_FIT_KEY)
// and the store answers the shopper's own car from it. It is kept as one
// line of plain words, so it reads the same on the product's page, in a
// search, or typed by hand:
//   «كيا سبورتج 2016 لحد 2022، هيونداي توسان من 2018، تويوتا كورولا»
//   «كل السيارات»
// A car the list does not name is only "not on the list": the shop is asked,
// and the store never says that a part does not fit.
// =====================================================================

import { normalizeArabic } from "./arabic-search";
import { CAR_MAKES, type CarName } from "./common-cars";
import type { LocaleCode } from "./types/store-config-v2";

/** A car on a product's list. No years = every year of it. */
export interface CarFit {
  car: string;
  from?: number;
  to?: number;
}

/** Every car, or the ones named. */
export type CarFits = "all" | CarFit[];

/** The two languages a car's name is known in; Kurdish reads the Arabic one. */
type Lang = "ar" | "en";
const nameLang = (locale: LocaleCode): Lang => (locale === "en" ? "en" : "ar");

/* ── Names ─────────────────────────────────────────────────────────── */

const words = (text: string): string[] => normalizeArabic(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const fold = (text: string): string => words(text).join("");
const spellings = (name: CarName): string[] => [...new Set(name.map(fold))];

interface KnownCar {
  make: number;
  names: string[];
  label: Record<Lang, string>;
}

const MAKES = CAR_MAKES.map((m) => spellings(m.name));
const CARS: KnownCar[] = CAR_MAKES.flatMap((m, make) =>
  m.models.map((model) => ({ make, names: spellings(model), label: { ar: `${m.name[0]} ${model[0]}`, en: `${m.name[1]} ${model[1]}` } })),
);

/** The names of the common cars, the best known first: one a make, then the next. */
export function commonCars(locale: LocaleCode): string[] {
  const lang = nameLang(locale);
  const longest = Math.max(...CAR_MAKES.map((m) => m.models.length));
  return Array.from({ length: longest }, (_, i) => i).flatMap((i) =>
    CAR_MAKES.flatMap((m) => (m.models[i] ? [`${m.name[lang === "ar" ? 0 : 1]} ${m.models[i][lang === "ar" ? 0 : 1]}`] : [])),
  );
}

/** Up to four words said together: «سي ار في» is one name, and so is "land cruiser". */
function phrases(text: string): Set<string> {
  const all = words(text);
  const out = new Set<string>();
  for (let i = 0; i < all.length; i++) for (let n = 1; n <= 4 && i + n <= all.length; n++) out.add(all.slice(i, i + n).join(""));
  return out;
}

/** A name this short («X7», "5") says nothing without its make. */
const SHORT = 3;

/** The common car a text names, by its longest matching model. */
function knownCar(text: string): KnownCar | null {
  const said = phrases(text);
  const whole = fold(text);
  const makes = MAKES.flatMap((names, i) => (names.some((n) => said.has(n)) ? [i] : []));
  let best: KnownCar | null = null;
  let length = 0;
  for (const car of CARS) {
    if (makes.length > 0 && !makes.includes(car.make)) continue;
    for (const name of car.names) {
      const named = name.length > SHORT ? whole.includes(name) : makes.length > 0 && said.has(name);
      if (named && name.length > length) {
        best = car;
        length = name.length;
      }
    }
  }
  return best;
}

/** The make a text names and nothing more: «كيا». */
function bareMake(text: string): number {
  return MAKES.findIndex((names) => names.includes(fold(text)));
}

/** A car's name in the reader's language, or as it was typed when it is not a common one. */
export function carLabel(car: string, locale: LocaleCode): string {
  const lang = nameLang(locale);
  const known = knownCar(car);
  if (known) return known.label[lang];
  const make = bareMake(car);
  return make >= 0 ? CAR_MAKES[make].name[lang === "ar" ? 0 : 1] : car.trim();
}

/** Whether a car's name, or any spelling of it, goes on with what was typed. */
function goesOn(car: KnownCar, start: string): boolean {
  const makes = MAKES[car.make];
  return makes.some((m) => m.startsWith(start)) || car.names.some((n) => n.startsWith(start) || makes.some((m) => (m + n).startsWith(start)));
}

/**
 * Cars to offer while one is typed, the best known first; `own` are the
 * shop's, and come before them. Nothing typed offers the first few.
 */
export function suggestCars(typed: string, locale: LocaleCode, limit: number, own: readonly string[] = []): string[] {
  const start = fold(typed);
  const mine = own.filter((name) => {
    const known = knownCar(name);
    if (known) return goesOn(known, start);
    return words(name).some((_, i, all) => all.slice(i).join("").startsWith(start));
  });
  const common = start ? CARS.filter((c) => goesOn(c, start)).map((c) => c.label[nameLang(locale)]) : commonCars(locale);
  return [...new Set([...mine.map((name) => carLabel(name, locale)), ...common])].slice(0, limit);
}

/* ── The line on the product ───────────────────────────────────────── */

const ALL_CARS: Record<LocaleCode, string> = { ar: "كل السيارات", en: "All cars", ku: "هەموو ئۆتۆمبێلێک" };
const EVERY = new Set([...Object.values(ALL_CARS), "جميع السيارات", "كل سيارة", "كل سياره", "every car", "any car", "universal"].map(fold));

const Y = "((?:19[6-9]|20[0-4])\\d)";
/** «2016 لحد 2022», «2016-2022», «من 2018», "until 2015", «2020» at a name's end. */
const YEARS = new RegExp(
  `^(.*?)[\\s(]*(?:(?:من|from)?\\s*${Y}\\s*(?:-|–|لحد|الى|إلى|لغاية|حتى|to|until)\\s*${Y}|(?:من|from|since)\\s*${Y}|${Y}\\s*(?:\\+|وفوق|وطالع|and up)|(?:لحد|لغاية|حتى|until|up to)\\s*${Y}|${Y})\\s*\\)?$`,
  "i",
);

const latin = (text: string): string =>
  text.replace(/[٠-٩۰-۹]/g, (d) => String((d.charCodeAt(0) - (d >= "۰" ? 0x06f0 : 0x0660)) % 10));

function readOne(raw: string): CarFit | null {
  const text = latin(raw).replace(/\s+/g, " ").trim();
  if (!text) return null;
  const m = text.match(YEARS);
  // «بيجو 2008» is a car, not a year of one: a name the years would eat stays whole.
  if (!m?.[1].trim() || (bareMake(m[1]) >= 0 && knownCar(text))) return { car: text };
  const [, car, from, to, since, up, until, only] = m;
  const years = [from, to, since ?? up, until, only].map((y) => (y ? Number(y) : undefined));
  const start = years[0] ?? years[2] ?? years[4];
  const end = years[1] ?? years[3] ?? years[4];
  return {
    car: car.trim(),
    ...(start !== undefined ? { from: end !== undefined ? Math.min(start, end) : start } : {}),
    ...(end !== undefined ? { to: start !== undefined ? Math.max(start, end) : end } : {}),
  };
}

/** The product's line, read; nothing written = null. */
export function readCarFits(line: string | null | undefined): CarFits | null {
  const cars: CarFit[] = [];
  for (const part of (line ?? "").split(/[،,;؛\n]+/)) {
    if (EVERY.has(fold(part))) return "all";
    const fit = readOne(part);
    if (fit) cars.push(fit);
  }
  return cars.length > 0 ? cars : null;
}

const YEARS_IN: Record<LocaleCode, Record<"both" | "from" | "to", string>> = {
  ar: { both: "{from} لحد {to}", from: "من {from}", to: "لحد {to}" },
  en: { both: "{from} to {to}", from: "from {from}", to: "until {to}" },
  ku: { both: "{from} تا {to}", from: "{from} بەرەو سەر", to: "تا {to}" },
};

/** «2016 لحد 2022», «من 2018», «لحد 2015», «2020», or nothing. */
export function carYears({ from, to }: Pick<CarFit, "from" | "to">, locale: LocaleCode): string {
  if (from !== undefined && from === to) return String(from);
  const say = from !== undefined && to !== undefined ? "both" : from !== undefined ? "from" : to !== undefined ? "to" : null;
  return say ? YEARS_IN[locale][say].replace("{from}", String(from)).replace("{to}", String(to)) : "";
}

/** A list as one line, its cars named in that language. */
export function writeCarFits(fits: CarFits, locale: LocaleCode): string {
  if (fits === "all") return ALL_CARS[locale];
  return fits.map((f) => `${carLabel(f.car, locale)} ${carYears(f, locale)}`.trim()).join(locale === "en" ? ", " : "، ");
}

/* ── The shopper's car ─────────────────────────────────────────────── */

/** `make`: the list names a whole make, and the car is one of it. */
function sameCar(listed: string, car: string): boolean {
  const make = bareMake(listed);
  const mine = knownCar(car);
  if (make >= 0) return mine ? mine.make === make : phrases(car).has(fold(listed)) || bareMake(car) === make;
  const theirs = knownCar(listed);
  if (theirs || mine) return theirs === mine;
  const a = fold(listed);
  const b = fold(car);
  return a === b || (Math.min(a.length, b.length) > SHORT && (a.includes(b) || b.includes(a)));
}

export type CarAnswer =
  /** On the list, and the year too. */
  | { is: "fits"; fit?: CarFit }
  /** On the list for some years, and the shopper gave none. */
  | { is: "needs_year"; fit: CarFit }
  /** On the list, for other years than the shopper's. */
  | { is: "other_years"; fit: CarFit }
  /** Only a make was written; these are the list's cars of it. */
  | { is: "needs_model"; fits: CarFit[] }
  | { is: "not_listed" };

/** What a product's list says about one car. */
export function askCarFits(fits: CarFits, car: { name: string; year?: string }): CarAnswer {
  if (fits === "all") return { is: "fits" };
  const matches = fits.filter((f) => sameCar(f.car, car.name));
  if (matches.length === 0) {
    const make = bareMake(car.name);
    const models = make >= 0 ? fits.filter((f) => knownCar(f.car)?.make === make) : [];
    return models.length > 0 ? { is: "needs_model", fits: models } : { is: "not_listed" };
  }
  const open = matches.find((f) => f.from === undefined && f.to === undefined);
  if (open) return { is: "fits", fit: open };
  const year = Number(latin(car.year ?? "").match(/\d{4}/)?.[0] ?? latin(car.name).match(/(?:19|20)\d\d/)?.[0]);
  if (!year) return { is: "needs_year", fit: matches[0] };
  const inside = matches.find((f) => year >= (f.from ?? 0) && year <= (f.to ?? 9999));
  return inside ? { is: "fits", fit: inside } : { is: "other_years", fit: matches[0] };
}
