// Which phones a shop's covers are sold for. A cover shop writes them as the
// options of a cover («iPhone 15», «ايفون 13 برو», «Galaxy A56») or in its
// name; both are read, and a phone that is written two ways counts once.

import { matchesAllTokens, searchTokens } from "@scheniders/shared";
import type { Product } from "../../../types";

/** What every phone's name begins with, by who makes it. */
const MAKERS: readonly [maker: string, words: RegExp][] = [
  ["iPhone", /iphone|[اأآ]يفون/gi],
  ["Galaxy", /samsung|galaxy|سامسون[گجغ]|[گجك]ا?لا?كسي/gi],
  ["Redmi", /redmi|ريدمي/gi],
  ["Xiaomi", /xiaomi|شاومي/gi],
  ["Poco", /poco|بوكو/gi],
  ["Honor", /honou?r|هونر/gi],
  ["Huawei", /huawei|هواوي/gi],
  ["Oppo", /oppo|[اأ]وبو/gi],
  ["Vivo", /vivo|فيفو/gi],
  ["Realme", /realme|ريلمي/gi],
  ["Infinix", /infinix|[اإ]نفنكس/gi],
  ["Tecno", /tecno|تكنو/gi],
  ["Pixel", /google|pixel|بكسل/gi],
];
const SAID: readonly [RegExp, string][] = [
  [/برو/g, "Pro"],
  [/ماكس/g, "Max"],
  [/[اأ]لترا/g, "Ultra"],
  [/بلس/g, "Plus"],
  [/نوت/g, "Note"],
  [/ميني/g, "Mini"],
  [/[اإ]ير/g, "Air"],
];

export interface Model {
  maker: string;
  /** The part people say: «15», «S25», «A56». */
  number: string;
  /** What comes after or before it: «Pro Max», «Ultra», «Note». */
  kind: string;
}

/** The phone a label names, or null when it names something else («L», «1.5m»). */
export function readModel(label: string): Model | null {
  const found = MAKERS.filter(([, words]) => label.search(words) >= 0);
  if (found.length === 0) return null;
  // «Xiaomi Redmi Note 14» is a Redmi: the last name is the one people use.
  const maker = found.length > 1 ? (found.find(([m]) => m !== "Xiaomi" && m !== "Huawei") ?? found[0])[0] : found[0][0];
  const bare = [...found.map(([, words]) => [words, " "] as const), ...SAID].reduce<string>((s, [re, to]) => s.replace(re, ` ${to} `), label);
  const parts = bare.replace(/[()/,،_-]+/g, " ").trim().split(/\s+/).filter(Boolean);
  const at = parts.findIndex((p) => /\d/.test(p));
  const number = at >= 0 ? parts[at] : parts[0];
  if (!number) return null;
  return { maker, number: number.toUpperCase(), kind: parts.filter((_, i) => i !== (at >= 0 ? at : 0)).join(" ") };
}

export const modelName = ({ maker, number, kind }: Model) => (kind === "Note" ? `${maker} ${kind} ${number}` : `${maker} ${number} ${kind}`).trim();

const PHONE_OPTION = /موبايل|موديل|جهاز|تلفون|هاتف|model|phone|device|مۆبایل/i;

/** The labels a product is sold in, the ones still to be had. */
function labelsOf(p: Product): string[] {
  const options = (p.options ?? []).filter((o) => o.option_type === "size" || o.option_type === "custom" || PHONE_OPTION.test(o.name));
  return options.flatMap((o) =>
    o.values.filter((v) => !p.variant_summary || p.variant_summary.some((row) => row.available > 0 && row.option_values?.[o.name] === v)),
  );
}

export interface Fit {
  model: Model;
  products: Product[];
}

/** Every phone the products are sold for, the best covered first, then the
 *  phones the shop named itself, up to `limit`. */
export function phonesOf(products: readonly Product[], named: readonly string[], limit: number): Fit[] {
  const all = new Map<string, Fit>();
  const at = (model: Model) => {
    const key = modelName(model).toLowerCase();
    const fit = all.get(key) ?? { model, products: [] };
    all.set(key, fit);
    return fit;
  };
  for (const p of products) {
    for (const model of labelsOf(p).map(readModel)) {
      if (model && !at(model).products.includes(p)) at(model).products.push(p);
    }
  }
  const own = named.map(readModel).filter((m): m is Model => m !== null).map(at);
  for (const fit of all.values()) {
    // Sold for one phone only, and so named after it.
    const tokens = searchTokens(modelName(fit.model));
    for (const p of products) if (!fit.products.includes(p) && labelsOf(p).every((l) => !readModel(l)) && matchesAllTokens(p.name, tokens)) fit.products.push(p);
  }
  const rest = [...all.values()].filter((f) => !own.includes(f)).sort((a, b) => b.products.length - a.products.length);
  // The shop's own list keeps its order and comes first.
  return [...own, ...rest].slice(0, limit);
}
