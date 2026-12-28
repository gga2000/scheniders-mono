// =====================================================================
// What a tool works on
// =====================================================================
// A tool shop writes it on the product (the detail with the key
// WORKS_ON_KEY) as one line of plain words, so it reads the same in the
// product's facts, in a search, or typed by hand: «خشب، حديد، طابوق».
// The store shows each with a photo of the material and in the reader's
// language. A word that is not here stays as the shop typed it.
// =====================================================================

import { normalizeArabic } from "./arabic-search";
import type { LocaleCode } from "./types/store-config-v2";

/** One material in each language: how it is written first, then what else it is called. */
type Words = Record<LocaleCode, readonly [string, ...string[]]>;

/** By photo: the material itself, then its near kin, which hang under the same
 *  photo and keep names of their own (ceramic is not told as tile). */
const MATERIALS = {
  wood: [
    { ar: ["خشب", "خشبي"], en: ["Wood", "Timber"], ku: ["دار", "تەختە"] },
    { ar: ["MDF", "ام دي اف"], en: ["MDF"], ku: ["MDF"] },
    { ar: ["بلايوود"], en: ["Plywood"], ku: ["پلایوود"] },
  ],
  iron: [
    { ar: ["حديد", "معدن", "معادن"], en: ["Metal", "Metals", "Iron"], ku: ["ئاسن", "کانزا"] },
    { ar: ["ستيل", "فولاذ"], en: ["Steel"], ku: ["پۆڵا"] },
    { ar: ["ستانلس", "ستانلس ستيل"], en: ["Stainless steel", "Stainless"], ku: ["ستانلس ستیل", "ستانلس"] },
  ],
  aluminium: [{ ar: ["ألمنيوم", "المنيوم"], en: ["Aluminium", "Aluminum"], ku: ["ئەلەمنیۆم"] }],
  brick: [{ ar: ["طابوق", "طابوك", "طوب"], en: ["Brick", "Bricks"], ku: ["خشت"] }],
  concrete: [
    { ar: ["كونكريت", "خرسانة"], en: ["Concrete"], ku: ["کۆنکرێت"] },
    { ar: ["بلوك"], en: ["Concrete block", "Block", "Blocks"], ku: ["بلۆک"] },
    { ar: ["سمنت", "إسمنت"], en: ["Cement"], ku: ["چیمەنتۆ"] },
  ],
  tile: [
    { ar: ["كاشي"], en: ["Tile", "Tiles"], ku: ["کاشی"] },
    { ar: ["سيراميك"], en: ["Ceramic", "Ceramics"], ku: ["سیرامیک"] },
    { ar: ["بورسلين"], en: ["Porcelain"], ku: ["پۆرسلین"] },
  ],
  plaster: [
    { ar: ["جص", "بورق", "بورك", "جبس"], en: ["Plaster", "Gypsum"], ku: ["گەچ"] },
    { ar: ["جبسن بورد", "جبسم بورد", "جبس بورد", "كبسن بورد"], en: ["Drywall", "Gypsum board", "Plasterboard"], ku: ["جبسن بۆرد"] },
  ],
  marble: [
    { ar: ["مرمر", "رخام"], en: ["Marble"], ku: ["مەڕمەڕ"] },
    { ar: ["كرانيت"], en: ["Granite"], ku: ["گرانیت"] },
    { ar: ["حجر"], en: ["Stone"], ku: ["بەرد"] },
  ],
  plastic: [
    { ar: ["بلاستك", "بلاستيك"], en: ["Plastic"], ku: ["پلاستیک"] },
    { ar: ["PVC", "بي في سي"], en: ["PVC"], ku: ["PVC"] },
  ],
  glass: [{ ar: ["جام", "جامة", "زجاج"], en: ["Glass"], ku: ["شووشە"] }],
} as const satisfies Record<string, readonly [Words, ...Words[]]>;

export type MaterialId = keyof typeof MATERIALS;

/** The ones the store has a photo of, the ones asked for most first. */
export const MATERIAL_IDS = Object.keys(MATERIALS) as MaterialId[];

export const materialName = (id: MaterialId, locale: LocaleCode): string => MATERIALS[id][0][locale][0];

/** One material on a product's line: the photo it has, and the shop's own word for it. */
export interface WorkedOn {
  id: MaterialId | null;
  said: string;
}

/** «الخشب» and «خشب» are one word. */
const fold = (text: string): string =>
  normalizeArabic(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((word) => word.replace(/^ال(?=..)/, ""))
    .join(" ");

const KNOWN = MATERIAL_IDS.flatMap((id) =>
  MATERIALS[id].map((words: Words) => ({ id, words, names: [...words.ar, ...words.en, ...words.ku].map(fold) })),
);

/** The material when its name is all that was said. */
const named = ({ said }: Pick<WorkedOn, "said">) => {
  const name = fold(said);
  return KNOWN.find(({ names }) => names.includes(name));
};

/** The photo a few words belong under: «الخشب الصلب» is wood. */
function materialOf(text: string): MaterialId | null {
  const said = ` ${fold(text)} `;
  return (named({ said: text }) ?? KNOWN.find(({ names }) => names.some((name) => said.includes(` ${name} `))))?.id ?? null;
}

/** «خشب وحديد وطابوق»: the «و» stands on the next word, and only before a
 *  material does it begin a new one. */
function joined(part: string): string[] {
  const out: string[][] = [[]];
  for (const word of part.split(/\s+/)) {
    const next = word.startsWith("و") ? word.slice(1) : "";
    if (next && out[out.length - 1].length > 0 && materialOf(next)) out.push([next]);
    else out[out.length - 1].push(word);
  }
  return out.map((words) => words.join(" "));
}

/** The materials a line names, each once, in the shop's order. */
export function readWorksOn(line: string): WorkedOn[] {
  const seen = new Set<unknown>();
  return line
    .split(/[,،;؛/|\n]+|\s(?:and|&|و)\s/iu)
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter((part) => fold(part))
    .flatMap(joined)
    .map((said) => ({ id: materialOf(said), said }))
    .filter((one) => {
      const key = named(one) ?? fold(one.said);
      return !seen.has(key) && seen.add(key);
    });
}

/** A material in the reader's words: its name in their language, the shop's
 *  own spelling of it where there are two, or whatever else the shop typed. */
export function workedOnName(one: WorkedOn, locale: LocaleCode): string {
  const words = named(one)?.words[locale];
  return words ? (words.find((word) => fold(word) === fold(one.said)) ?? words[0]) : one.said;
}

/** Is it this material itself, not a near kin of it or a longer wording? */
export const isMaterial = (one: WorkedOn, id: MaterialId): boolean => named(one)?.words === MATERIALS[id][0];

export const writeWorksOn = (list: readonly WorkedOn[], locale: LocaleCode): string =>
  list.map((one) => workedOnName(one, locale)).join(locale === "en" ? ", " : "، ");
