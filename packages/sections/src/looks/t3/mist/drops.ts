// The materials we have a photo of, each caught in a drop of glass, and how
// a product's own words lead to them. Only what the merchant wrote counts:
// the notes they filled in, the product's name and its description.

import { resolveI18n, searchTokens, type LocaleCode } from "@scheniders/shared";
import type { Product } from "../../../types";
import { cardLine, say } from "../shared";

interface DropKind {
  /** File name of the photo, and the drop's id. */
  id: string;
  ar: string;
  en: string;
  /** The words shops write it with, folded for search, without «ال». */
  words: readonly string[];
  /** Words that also mean something else: «جلد» is leather, «على الجلد» is
   *  on the skin. They count in the notes, and without «ال» in the name and
   *  the one short line, never in a long text. */
  shortOnly?: readonly string[];
}

const KINDS: readonly DropKind[] = [
  { id: "oud", ar: "عود", en: "Oud", words: ["عود", "oud", "agarwood"] },
  { id: "rose", ar: "ورد", en: "Rose", words: ["ورد", "ورده", "جوري", "rose"] },
  { id: "musk", ar: "مسك", en: "Musk", words: ["مسك", "musk"] },
  { id: "amber", ar: "عنبر", en: "Amber", words: ["عنبر", "amber"] },
  { id: "saffron", ar: "زعفران", en: "Saffron", words: ["زعفران", "saffron"] },
  { id: "vanilla", ar: "فانيلا", en: "Vanilla", words: ["فانيلا", "فانيليا", "vanilla"] },
  { id: "jasmine", ar: "ياسمين", en: "Jasmine", words: ["ياسمين", "رازقي", "jasmine"] },
  {
    id: "lemon", ar: "حمضيات", en: "Citrus",
    words: ["حمضيات", "ليمون", "برغموت", "برتقال", "ماندرين", "citrus", "lemon", "bergamot", "mandarin", "grapefruit"],
  },
  { id: "sandalwood", ar: "خشب", en: "Wood", words: ["خشب", "اخشاب", "صندل", "wood", "woods", "sandalwood", "cedar", "cedarwood"] },
  { id: "incense", ar: "بخور", en: "Incense", words: ["بخور", "لبان", "incense", "frankincense"] },
  { id: "leather", ar: "جلد", en: "Leather", words: ["leather"], shortOnly: ["جلد", "جلود"] },
  { id: "cardamom", ar: "هيل", en: "Cardamom", words: ["هيل", "cardamom"] },
  { id: "coffee", ar: "قهوة", en: "Coffee", words: ["قهوه", "coffee"] },
  { id: "cinnamon", ar: "دارسين", en: "Cinnamon", words: ["دارسين", "قرفه", "cinnamon"] },
  { id: "tobacco", ar: "تبغ", en: "Tobacco", words: ["تبغ", "tobacco"] },
  { id: "patchouli", ar: "باتشولي", en: "Patchouli", words: ["باتشولي", "patchouli"] },
  { id: "lavender", ar: "لافندر", en: "Lavender", words: ["لافندر", "خزامي", "lavender"] },
  { id: "peony", ar: "فاوانيا", en: "Peony", words: ["فاوانيا", "peony"] },
  { id: "berries", ar: "توت", en: "Berries", words: ["توت", "berries", "berry", "raspberry", "blackberry"] },
  { id: "peach", ar: "خوخ", en: "Peach", words: ["خوخ", "peach"] },
  { id: "apple", ar: "تفاح", en: "Apple", words: ["تفاح", "apple"] },
  { id: "caramel", ar: "كراميل", en: "Caramel", words: ["كراميل", "caramel"] },
  { id: "coconut", ar: "جوز الهند", en: "Coconut", words: ["coconut"] },
  { id: "cotton", ar: "قطن", en: "Cotton", words: ["cotton"], shortOnly: ["قطن"] },
];

/** One photographed material, ready to draw. */
export interface Drop {
  id: string;
  label: string;
  image: string;
}

const PHOTOS = "/example-products/looks/t3_mist";

/** A drop with nothing in it, for a note we have no photo of. */
export const CLEAR_DROP = `${PHOTOS}/drop-clear.webp`;

const toDrop = (k: DropKind, locale: LocaleCode): Drop => ({ id: k.id, label: say(locale, k.ar, k.en), image: `${PHOTOS}/drop-${k.id}.webp` });

/** A written word and the word inside it: «والزعفران» and «بالزعفران» both
 *  say «زعفران». The word as written stays too, since «ورد» starts with a
 *  letter that elsewhere only means "and". */
function forms(word: string): string[] {
  const out = [word];
  for (const head of ["وال", "بال", "لل", "ال", "و", "ب"]) {
    if (word.startsWith(head) && word.length - head.length >= 3) out.push(word.slice(head.length));
  }
  return out;
}

const tokensOf = (text: string) => searchTokens(text.replace(/[^\p{L}\p{M}\p{N}\s]+/gu, " "));
const wordsOf = (text: string): ReadonlySet<string> => new Set(tokensOf(text).flatMap(forms));
/** As written, or after «و»: a list says «زعفران وجلد», never «الجلد». */
const bareWordsOf = (text: string): ReadonlySet<string> => new Set(tokensOf(text).flatMap((w) => [w, w.replace(/^و/, "")]));

const says = (kind: DropKind, words: ReadonlySet<string>, sure?: ReadonlySet<string>) =>
  kind.words.some((w) => words.has(w)) ||
  (sure !== undefined && (kind.shortOnly ?? []).some((w) => sure.has(w))) ||
  (kind.id === "coconut" && words.has("جوز") && words.has("هند"));

/** The photographed drop a note names («خشب الصندل», «Bulgarian rose»). */
export function dropFor(note: string, locale: LocaleCode): Drop | null {
  const words = wordsOf(note);
  const kind = KINDS.find((k) => says(k, words, words));
  return kind ? toDrop(kind, locale) : null;
}

/** The product's note groups, as the merchant filled them in. */
export function noteGroups(p: Pick<Product, "attributes">, locale: LocaleCode): { key: string; label: string; notes: string[] }[] {
  const attr = (p.attributes ?? []).find((a) => a.kind === "group_list" && a.def.key === "notes");
  if (!attr || attr.kind !== "group_list") return [];
  return attr.def.group_keys.flatMap((g) => {
    const notes = (attr.value[g.key] ?? []).map((n) => n.trim()).filter(Boolean);
    return notes.length > 0 ? [{ key: g.key, label: resolveI18n(g.label_i18n, locale), notes }] : [];
  });
}

/** Every drop the product's own words lead to, in the order of our list. */
export function dropsOf(p: Product, locale: LocaleCode): Drop[] {
  const line = `${p.name} ${cardLine(p)}`;
  const notes = wordsOf(noteGroups(p, locale).flatMap((g) => g.notes).join(" "));
  const short = wordsOf(line);
  const sure = bareWordsOf(line);
  const long = wordsOf(p.description ?? "");
  return KINDS.filter((k) => says(k, notes, notes) || says(k, short, sure) || says(k, long)).map((k) => toDrop(k, locale));
}
