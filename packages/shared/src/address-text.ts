// =====================================================================
// Reading an address the way a customer writes it
// =====================================================================
// «بغداد، الكرادة، قرب ساحة الحرية»: one line, told like telling a driver.
// readAddress() says which governorate it names, which words name the place
// and what the house is near. It needs no network, so a form can show the
// governorate the moment it is typed.
//
// When it names none, its places are looked up in our Iraq places list (the
// database's iraq_find_address) with `where` and `street` as its text, and
// settleAddress() turns that answer into what the form shows: found, or «بأي
// محافظة؟» when the same name is in several. A landmark is somewhere the house
// is NEAR, so its words are kept out of both: «الكرادة، قرب ساحة الحرية» is
// not in الحرية.
//
// Asking costs one tap; a wrong governorate sends the parcel to the wrong
// city. Our list knows only some of the country's streets and quarters, so a
// name that every city has («شارع المدارس», «حي الأمل») is asked about even
// when the list has it once.
//
// Nothing here changes what the customer wrote. The order keeps their words.
// =====================================================================

import { normalizeArabic } from "./arabic-search";
import { IRAQ_GOVERNORATES, resolveGovernorate, type GovernorateCode } from "./governorates";

/** A word folded the way the places list folds its names: one spelling, no «ال». */
function fold(word: string): string {
  return normalizeArabic(word).replace(/^ال(?=..)/, "");
}

interface GovernorateWord {
  code: GovernorateCode;
  /** The name as the customer's own word would be written properly: «الموصل», not «نينوى». */
  label: string;
  /**
   * Also a common quarter or street name («القادسية», «المثنى»): on its own it
   * is only a guess, so the places list is asked too.
   */
  weak?: true;
}

const WORDS: Array<GovernorateWord & { names: string[] }> = [
  { code: "BG", label: "بغداد", names: ["بغداد", "بەغداد", "baghdad", "bagdad"] },
  { code: "BA", label: "البصرة", names: ["البصرة", "basra", "basrah", "albasrah"] },
  { code: "ER", label: "أربيل", names: ["أربيل", "هولير", "erbil", "arbil", "irbil", "hawler"] },
  { code: "SU", label: "السليمانية", names: ["السليمانية", "سليماني", "sulaymaniyah", "sulaimaniyah", "sulaimaniya", "sulaimani", "slemani"] },
  { code: "DH", label: "دهوك", names: ["دهوك", "duhok", "dohuk", "dahuk"] },
  { code: "NI", label: "الموصل", names: ["الموصل", "mosul", "مووسڵ"] },
  { code: "NI", label: "نينوى", names: ["نينوى", "نينوا", "ninawa", "nineveh"] },
  { code: "KI", label: "كركوك", names: ["كركوك", "kirkuk", "kerkuk"] },
  { code: "DI", label: "ديالى", names: ["ديالى", "ديالا", "ديالة", "diyala"] },
  { code: "DI", label: "بعقوبة", names: ["بعقوبة", "baqubah", "baquba"] },
  { code: "AN", label: "الأنبار", names: ["الأنبار", "anbar"] },
  { code: "AN", label: "الرمادي", names: ["الرمادي", "ramadi"] },
  { code: "BB", label: "بابل", names: ["بابل", "babil", "babylon"] },
  { code: "BB", label: "الحلة", names: ["الحلة", "hilla", "hillah"] },
  { code: "KE", label: "كربلاء", names: ["كربلاء", "كربلا", "كربله", "karbala", "kerbala"] },
  { code: "NA", label: "النجف", names: ["النجف", "najaf"] },
  { code: "QA", label: "الديوانية", names: ["الديوانية", "diwaniyah", "diwaniya"] },
  { code: "QA", label: "القادسية", names: ["القادسية"], weak: true },
  { code: "MU", label: "السماوة", names: ["السماوة", "samawah", "samawa"] },
  { code: "MU", label: "المثنى", names: ["المثنى", "muthanna"], weak: true },
  { code: "DQ", label: "ذي قار", names: ["ذي قار", "ذيقار", "ذو قار", "dhi qar", "thi qar"] },
  { code: "DQ", label: "الناصرية", names: ["الناصرية", "nasiriyah", "nasiriya", "nasriya"] },
  { code: "WA", label: "واسط", names: ["واسط", "wasit"] },
  { code: "WA", label: "الكوت", names: ["الكوت", "kut"] },
  { code: "MA", label: "ميسان", names: ["ميسان", "maysan", "missan"] },
  { code: "MA", label: "العمارة", names: ["العمارة", "amarah", "amara"] },
  { code: "SA", label: "صلاح الدين", names: ["صلاح الدين", "صلاحدين", "salahaddin", "saladin"] },
  { code: "SA", label: "تكريت", names: ["تكريت", "tikrit"] },
];

/** Every name, folded, as its words: «ذي قار» is two. */
const GOVERNORATE_WORDS = new Map<string, GovernorateWord>();
for (const { names, ...word } of WORDS) {
  for (const name of names) GOVERNORATE_WORDS.set(name.split(" ").map(fold).join(" "), word);
}
for (const g of IRAQ_GOVERNORATES) {
  const key = g.name_ku.split(" ").map(fold).join(" ");
  if (!GOVERNORATE_WORDS.has(key)) GOVERNORATE_WORDS.set(key, { code: g.code, label: g.name });
}

/** What follows is near the house, not where it is. */
const NEAR_WORDS = new Set([
  ...["قرب", "قريب", "بقرب", "بالقرب", "يم", "جنب", "بجنب", "بجانب", "جانب", "بصف", "مقابل", "مقابيل", "قبال", "كبال", "گبال"],
  ...["مجاور", "خلف", "ورا", "وراء", "وره", "عند", "أمام", "كدام", "گدام", "قدام", "فوق", "فوك", "فوگ", "تحت", "بين"],
  ...["نزیک", "بەرامبەر", "پشت", "لای", "تەنیشت"],
  ...["near", "nearby", "beside", "behind", "opposite", "next"],
].map(normalizeArabic));

/** A house's own numbers: «محلة 905 زقاق 12 دار 5» says nothing the places list knows. */
const HOUSE_WORDS = new Set(["محلة", "زقاق", "دار", "رقم", "بيت", "منزل", "شقة", "طابق", "بلوك", "بلك", "قطعة", "فرع", "عمارة", "بناية"].map(normalizeArabic));

/** After one of these a governorate's name is part of another name: «شارع بغداد», «جسر ديالى», «حي الموصل». */
const NAMED_AFTER = new Set(
  [
    ...["شارع", "حي", "ساحة", "جامع", "مسجد", "حسينية", "مدرسة", "ثانوية", "كراج", "طريق", "باب", "مطعم", "فندق", "مستشفى", "صيدلية", "مول"],
    ...["جامعة", "كلية", "سوق", "أسواق", "سيطرة", "تقاطع", "جسر", "نهر", "معمل", "مصفى", "مطار", "ملعب", "مكتب", "شركة", "معرض", "دورة", "مجمع"],
  ].map(normalizeArabic),
);

/**
 * A building in the middle of a line starts how to find the door: «البياع عمارة
 * الأطباء طابق 2». Its name is not a quarter's.
 */
const BUILDINGS = new Set(
  [
    ...["عمارة", "بناية", "بيت", "محل", "محلات", "مطعم", "صيدلية", "عيادة", "مكتب", "شركة", "مخبز", "فرن", "أسواق", "معرض", "مول", "فندق"],
    ...["صالون", "قاعة", "جامع", "مسجد", "حسينية", "مدرسة", "ثانوية", "روضة", "مستشفى", "مستوصف", "كراج", "كافيه"],
  ].map(fold),
);

/** «حي الجامعة شارع الربيع»: the quarter says where, the street helps when the quarter is in many places. */
const STREET = normalizeArabic("شارع");
const QUARTER = normalizeArabic("حي");

/** Words that say "governorate" before its name, so a weak name is meant. */
const SAYS_GOVERNORATE = new Set(["محافظة", "محافظه"].map(normalizeArabic));
/** Titles written after a name: «النجف الأشرف», «كربلاء المقدسة». */
const EPITHETS = new Set(["اشرف", "مقدسه"]);
/** «بغداد الجديدة» and «البصرة القديمة» are places in their governorate, not its name alone. */
const MAKES_A_PLACE = new Set(["جديده", "قديمه"]);

interface Word {
  /** As the customer wrote it. */
  raw: string;
  /** One spelling, article kept. */
  plain: string;
  /** One spelling, no article: how places are matched. */
  key: string;
}

/** Punctuation and line breaks end a thought; so does a hyphen with space around it or at a word's edge. */
const SEPARATORS = /[،,؛;:/\\|\n\r()[\]{}«»"“”.!؟?*•]+|\s[-–—]+\s?|[-–—]+\s/;

/** Marks inside a word: tatweel, the invisible joiners, harakat. */
const INSIDE_A_WORD = /[\u200b-\u200f\u0640\u064b-\u0652\u0670]/g;

/** Words as the places list splits them, so its answer can point at them. */
function segmentsOf(text: string): Word[][] {
  return text
    .replace(INSIDE_A_WORD, "")
    .split(SEPARATORS)
    .map((part) =>
      (part ?? "")
        .split(/[^\p{L}\p{N}\p{M}]+/u)
        .filter((raw, i, all) => raw !== "" && raw !== all[i - 1])
        .map((raw) => ({ raw, plain: normalizeArabic(raw), key: fold(raw) }))
        .filter((word) => word.plain !== ""),
    )
    .filter((words) => words.length > 0);
}

const spoken = (words: readonly Word[]) => words.map((w) => w.raw).join(" ");
/** «قرب ساحة الحرية، مقابل صيدلية النور»: each thing the house is near, apart. */
const spokenNear = (words: readonly Word[]) =>
  words.map((w, i) => (i > 1 && NEAR_WORDS.has(w.plain) ? `، ${w.raw}` : i > 0 ? ` ${w.raw}` : w.raw)).join("");
const isHouseNumber = (words: readonly Word[], at: number) => HOUSE_WORDS.has(words[at].plain) && /^\d/.test(words[at + 1]?.plain ?? "");
/** «العمارة» is the city, «عمارة» a building; in «شارع الجامع» it is the street's name. */
const isBuilding = (words: readonly Word[], at: number) =>
  BUILDINGS.has(words[at].key) && !(words[at].key === "عماره" && words[at].plain !== words[at].key) && !NAMED_AFTER.has(words[at - 1]?.plain ?? "");
const withoutHouseNumbers = (words: readonly Word[]) => words.filter((_, i) => !isHouseNumber(words, i) && !(i > 0 && isHouseNumber(words, i - 1)));

interface Named {
  word: GovernorateWord;
  weak: boolean;
  /** First word of the name, and how many words it takes with its title. */
  at: number;
  length: number;
  /** The name also starts a place of its own, so it stays in `where`. */
  keep: boolean;
}

/** The first governorate named in these words. */
function governorateNamed(words: readonly Word[]): Named | null {
  for (let at = 0; at < words.length; at++) {
    const before = at > 0 ? words[at - 1].plain : "";
    if (NAMED_AFTER.has(before)) continue;
    for (const size of [2, 1]) {
      if (at + size > words.length) continue;
      const word = GOVERNORATE_WORDS.get(words.slice(at, at + size).map((w) => w.key).join(" "));
      if (!word) continue;
      // «عمارة 12» is a building; the city is always written «العمارة».
      if (word.label === "العمارة" && words[at].plain === words[at].key && /[؀-ۿ]/.test(words[at].plain)) continue;
      const after = words[at + size]?.key ?? "";
      return {
        word,
        weak: Boolean(word.weak) && !SAYS_GOVERNORATE.has(before),
        at,
        length: size + (EPITHETS.has(after) ? 1 : 0),
        keep: MAKES_A_PLACE.has(after),
      };
    }
  }
  return null;
}

export interface AddressReading {
  /** The governorate the text names; null when it names none. */
  governorate: GovernorateCode | null;
  /** Its name in the customer's own terms («الموصل» for نينوى), "" when none. */
  governorateName: string;
  /** A governorate the text may mean, when its name is also a common quarter («القادسية»). */
  maybe: GovernorateCode | null;
  /** The words that may name a place. */
  where: string;
  /** The street, from «شارع» on; "" when none is named or it is all there is (then it is `where`). */
  street: string;
  /** What the house is near, in the customer's words: «قرب ساحة الحرية». */
  landmark: string | null;
  /** Whether the text says more than a governorate: a driver cannot find «بغداد». */
  tellsMore: boolean;
}

const LANDMARK_LENGTH = 60;
/** An address line, not an essay. The places list reads as many. */
const WORDS_READ = 16;
const firstWords = (parts: readonly string[], count: number) => parts.join(" ").split(" ").slice(0, count).join(" ");

export function readAddress(text: string): AddressReading {
  const place: Word[][] = [];
  const near: Word[][] = [];
  for (const words of segmentsOf(text)) {
    // «أمام» is "in front of"; with the article («شارع الإمام علي») it is a name.
    const cut = words.findIndex((w, i) => NEAR_WORDS.has(w.plain) || (i > 0 && isBuilding(words, i)));
    if (cut < 0) place.push(words);
    else {
      if (cut > 0) place.push(words.slice(0, cut));
      near.push(words.slice(cut));
    }
  }

  let named: Named | null = null;
  const take = (groups: Word[][]) => {
    for (const [i, words] of groups.entries()) {
      const found = governorateNamed(words);
      if (!found || (named && (!named.weak || found.weak))) continue;
      named = found;
      if (!found.keep) groups[i] = [...words.slice(0, found.at), ...words.slice(found.at + found.length)];
      if (!found.weak) return;
    }
  };
  take(place);
  // «قرب مول المنصور بغداد»: said at the end, after the landmark.
  if (!named) take(near);
  const governorate = named as Named | null;

  const areas: string[] = [];
  const streets: string[] = [];
  for (const words of place) {
    const told = withoutHouseNumbers(words).filter((w) => !SAYS_GOVERNORATE.has(w.plain));
    const at = told.findIndex((w) => w.plain === STREET);
    const [area, street] = at < 0 ? [told, []] : [told.slice(0, at), told.slice(at)];
    if (area.length > 0) areas.push(spoken(area));
    if (street.length > 0) streets.push(spoken(street));
  }
  // A weak name may be the quarter itself, so the places list still sees it.
  if (governorate?.weak && !governorate.keep) areas.unshift(governorate.word.label);
  if (areas.length === 0) areas.push(...streets.splice(0));

  const landmark = near
    .map((words) => {
      const end = words.findIndex((_, i) => i > 0 && isHouseNumber(words, i));
      return spokenNear(end < 0 ? words : words.slice(0, end));
    })
    .find((said) => said.includes(" "));

  const letters = [...place, ...near].flat().filter((w) => !SAYS_GOVERNORATE.has(w.plain)).map((w) => w.plain).join("");
  const sure = governorate && !governorate.weak;
  return {
    governorate: sure ? governorate.word.code : null,
    governorateName: sure ? governorate.word.label : "",
    maybe: governorate?.weak ? governorate.word.code : null,
    where: firstWords(areas, WORDS_READ),
    street: firstWords(streets, WORDS_READ),
    landmark: landmark ? landmark.slice(0, LANDMARK_LENGTH) : null,
    tellsMore: letters.length >= 3,
  };
}

/** One row of iraq_find_address. */
export interface FoundPlace {
  governorate_code: string;
  /** The place as our list writes it; null when a whole district was named. */
  place: string | null;
  district: string | null;
  /** contains | district (the text names a whole district) | fuzzy (a guess at a misspelled name). */
  confidence: string;
  /** The name of a street or a building: it helps to choose between governorates, no more. */
  aside: boolean;
  /** The words it matched, counted from 1 through `where` then `street`. */
  first_word: number;
  words: number;
  /** Their letters; for a guess, how alike the names are out of 100. */
  chars: number;
  /** Made of common words: being in this governorate only says that our list knows one. */
  common: boolean;
}

export type AddressAnswer =
  | {
      state: "found";
      governorate: GovernorateCode;
      /** «بغداد» or «الموصل»: as the customer calls it. */
      governorateName: string;
      /** «الكرادة»: the customer's own words. Null when only the governorate is known. */
      place: string | null;
      landmark: string | null;
    }
  | {
      state: "ask";
      /** The name that is in several governorates; null when nothing was recognised. */
      word: string | null;
      /** Where it is, likeliest first; empty when nothing was recognised. */
      options: GovernorateCode[];
    };

/** Kurdish place names end in a real ه («كويه»); in the rest of the list it stands for ة («الناصريه»). */
const KURDISH: readonly GovernorateCode[] = ["ER", "SU", "DH"];

/** As it sounds: most people hear ض and ظ as one («الاعضمية»). */
const sound = (word: string) => fold(word).replace(/ظ/g, "ض");
/** What a hurried hand leaves out of a word: «ال», the hamza, ة. */
const isWrittenBetter = (word: string, than: string) =>
  (word.startsWith("ال") && !than.startsWith("ال")) || (/[أإآة]/.test(word) && !/[أإآة]/.test(than));
/** A ه that is not a hurried ة. */
const ENDS_IN_HA = /(الله|مياه|فقيه|نزيه|وجيه|شبيه|وجه|عبده)$/;
const PLACE_WORDS = 4;

/** The place as the customer wrote it, each word at its best: «الكراده» is «الكرادة». */
function placeName(words: readonly string[], code: GovernorateCode, listed: readonly string[] = []): string | null {
  const best = words.map((word) => listed.find((l) => sound(l) === sound(word) && isWrittenBetter(l, word)) ?? word);
  if (best.length === 0) return null;
  if (KURDISH.includes(code)) return best.join(" ");
  return best.map((w) => (/^[\u0621-\u064a]{3,}ه$/.test(w) && !ENDS_IN_HA.test(w) ? `${w.slice(0, -1)}ة` : w)).join(" ");
}

/** What the list found, in the customer's words; a misspelled name is written as the list writes it. */
function foundName(row: FoundPlace, code: GovernorateCode, said: readonly string[]): string | null {
  const listed = (row.place ?? row.district ?? "").split(/[\s/–-]+/).filter(Boolean);
  const from = row.first_word - 1;
  const words = said.slice(from, from + row.words);
  if (isTypo(row, said)) return placeName(words.map((w, i) => (w.startsWith("ال") && !listed[i]?.startsWith("ال") ? `ال${listed[i]}` : (listed[i] ?? w))), code);
  const before = sound(said[from - 1] ?? "");
  return placeName(before === QUARTER || before === STREET ? [before, ...words] : words, code, listed);
}

/**
 * District names that say little on their own: «العامرية» is a district by
 * الفلوجة and the best known quarter of بغداد, «الغدير» a municipality of بغداد
 * and a quarter in five governorates. Every other district name means the
 * district («الكاظمية»), even when a small quarter elsewhere carries it.
 */
const SHARED_DISTRICT_NAMES = new Set(["العامرية", "الغدير", "الحسينية", "الموفقية", "الإصلاح"].map(fold));
/** What naming a whole district is worth: more than any quarters' names together. */
const DISTRICT_WEIGHT = 10;
const OPTIONS_SHOWN = 6;
/** Roughly by how many people live there: which governorate to offer first when a name says nothing. */
const BY_PEOPLE: readonly GovernorateCode[] = ["BG", "NI", "BA", "ER", "SU", "DQ", "BB", "AN", "DI", "NA", "KI", "SA", "WA", "KE", "DH", "QA", "MA", "MU"];
const byPeople = (a: GovernorateCode, b: GovernorateCode) => BY_PEOPLE.indexOf(a) - BY_PEOPLE.indexOf(b);

/** One name the text says, and the governorates our list has it in. */
interface SaidName {
  from: number;
  to: number;
  aside: boolean;
  holders: Map<GovernorateCode, FoundPlace>;
}

/** The longest first, and nothing inside it: «عرصات الهندية» is a street of بغداد, not the district الهندية. */
function namesSaid(places: readonly FoundPlace[]): SaidName[] {
  const names: SaidName[] = [];
  const longest = [...places].sort((a, b) => b.words - a.words || a.first_word - b.first_word);
  for (const row of longest) {
    const code = resolveGovernorate(row.governorate_code)?.code;
    if (!code) continue;
    const from = row.first_word;
    const to = from + row.words;
    const held = names.find((name) => name.from < to && name.to > from);
    if (!held) names.push({ from, to, aside: row.aside, holders: new Map([[code, row]]) });
    else if (held.from === from && held.to === to && !held.holders.has(code)) held.holders.set(code, row);
  }
  return names;
}

interface Candidate {
  code: GovernorateCode;
  /** The place to show: the quarter, before its district and its street. */
  best: FoundPlace;
  /** How much its quarters and districts speak for it: a name that is in few governorates says more. */
  weight: number;
  /** The same of its streets and buildings. They only choose between governorates that have the quarter. */
  asides: number;
  /** The names found in it, and whether one of them is in no other governorate. */
  names: number;
  alone: boolean;
  /** One name is enough: a whole district, or a quarter with a name of its own. */
  certain: boolean;
}

/** One letter added, left out or taken for another: «الزعفرنية». A short word becomes another word that way. */
function oneLetterOff(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 6) return false;
  let from = 0;
  while (from < a.length && a[from] === b[from]) from++;
  let end = 0;
  while (end < Math.min(a.length, b.length) - from && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  return Math.max(a.length, b.length) - from - end <= 1;
}

/** Whether a guess is one slip away from the word the customer wrote. */
const isTypo = (row: FoundPlace, said: readonly string[]) =>
  row.confidence === "fuzzy" && !/\s/.test(row.place ?? " ") && oneLetterOff(sound(said[row.first_word - 1] ?? ""), sound(row.place ?? ""));

/** The governorates the text may be in, the likeliest first. */
function candidates(places: readonly FoundPlace[], said: readonly string[]): Candidate[] {
  const byCode = new Map<GovernorateCode, Candidate>();
  const names = namesSaid(places).sort((a, b) => Number(a.aside) - Number(b.aside) || b.from - a.from);
  for (const { aside, holders } of names) {
    for (const [code, row] of holders) {
      const held = byCode.get(code) ?? { code, best: row, weight: 0, asides: 0, names: 0, alone: false, certain: false };
      byCode.set(code, held);
      if (!aside && held.best.confidence === "district" && row.confidence !== "district") held.best = row;
      const guessed = row.confidence === "fuzzy";
      const typo = isTypo(row, said);
      const district = row.confidence === "district" && !SHARED_DISTRICT_NAMES.has(fold(row.district ?? ""));
      const share = guessed && !typo ? row.chars / 1000 : (row.common ? 0.5 : 1) / holders.size;
      if (aside) held.asides += share;
      else held.weight += share + (district ? DISTRICT_WEIGHT : 0);
      held.names += 1;
      held.alone ||= holders.size === 1;
      held.certain ||= !aside && (district || typo || (holders.size === 1 && !row.common && !guessed));
    }
  }
  return [...byCode.values()].sort((a, b) => (ahead(a, b) ? -1 : ahead(b, a) ? 1 : byPeople(a.code, b.code)));
}

/** Whether the text speaks more for `a` than for `b`. */
function ahead(a: Candidate, b: Candidate): boolean {
  const gap = Math.abs(a.weight - b.weight) > 1e-9 ? a.weight - b.weight : a.asides - b.asides;
  return gap > 1e-9;
}

/**
 * What the form shows for this address. `known` is the governorate the
 * customer already picked, or the one this browser ordered to before: it
 * settles a name that is in several, never one the text says itself.
 */
export function settleAddress(reading: AddressReading, places: readonly FoundPlace[], known: GovernorateCode | null): AddressAnswer {
  const where = reading.where.split(" ").filter(Boolean);
  const said = [...where, ...reading.street.split(" ").filter(Boolean)];
  const found = (code: GovernorateCode, row?: FoundPlace): AddressAnswer => ({
    state: "found",
    governorate: code,
    governorateName: reading.governorateName || (resolveGovernorate(code)?.name ?? code),
    place: row ? foundName(row, code, said) : placeName(where.slice(0, PLACE_WORDS), code),
    landmark: reading.landmark,
  });
  if (reading.governorate) return found(reading.governorate);

  const ranked = candidates(places, said);
  const [top, next] = ranked;
  const { maybe } = reading;
  const meant = ranked.find((c) => c.code === maybe);
  if (meant) return found(meant.code, meant.best);
  const mine = ranked.find((c) => c.code === known);
  // A street alone is no reason to doubt where this customer lives.
  if (known && (!top || top.weight === 0 || (mine && !ahead(top, mine)))) return found(known, mine?.best);
  if (!top) return { state: "ask", word: null, options: maybe ? [maybe] : [] };
  if (!maybe && (!next || ahead(top, next)) && (top.certain || (top.names > 1 && top.alone))) return found(top.code, top.best);

  // The governorate they know first, then the likeliest; between equals, the biggest.
  const rank = new Map(ranked.map((c) => [c.code, ahead(top, c) ? ranked.indexOf(c) : 0]));
  if (maybe) rank.set(maybe, 0);
  if (known) rank.set(known, -1);
  const options = [...rank.keys()].sort((a, b) => (rank.get(a) ?? 0) - (rank.get(b) ?? 0) || byPeople(a, b));
  const shown = options.slice(0, OPTIONS_SHOWN);
  if (maybe && !shown.includes(maybe)) shown.splice(-1, 1, maybe);
  return { state: "ask", word: top.best.confidence === "fuzzy" ? placeName(said, top.code) : foundName(top.best, top.code, said), options: shown };
}
