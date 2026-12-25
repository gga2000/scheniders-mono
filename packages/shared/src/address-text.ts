// =====================================================================
// Reading an address the way a customer writes it
// =====================================================================
// «بغداد، الكرادة، قرب ساحة الحرية»: one line, told like telling a driver.
// readAddress() says which governorate it names, which words name the place
// and what the house is near. It needs no network, so a form can show the
// governorate the moment it is typed.
//
// The place itself is looked up in our Iraq places list (the database's
// iraq_find_address) with `where` and `street` as its text, and
// settleAddress() turns that answer into what the form shows: found, or «بأي
// محافظة؟» when the same name is in several. A landmark is somewhere the house
// is NEAR, so its words are kept out of both: «الكرادة، قرب ساحة الحرية» is
// not in الحرية.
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
  { code: "NI", label: "نينوى", names: ["نينوى", "ninawa", "nineveh"] },
  { code: "KI", label: "كركوك", names: ["كركوك", "kirkuk", "kerkuk"] },
  { code: "DI", label: "ديالى", names: ["ديالى", "diyala"] },
  { code: "DI", label: "بعقوبة", names: ["بعقوبة", "baqubah", "baquba"] },
  { code: "AN", label: "الأنبار", names: ["الأنبار", "anbar"] },
  { code: "AN", label: "الرمادي", names: ["الرمادي", "ramadi"] },
  { code: "BB", label: "بابل", names: ["بابل", "babil", "babylon"] },
  { code: "BB", label: "الحلة", names: ["الحلة", "hilla", "hillah"] },
  { code: "KE", label: "كربلاء", names: ["كربلاء", "karbala", "kerbala"] },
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
  { code: "SA", label: "صلاح الدين", names: ["صلاح الدين", "salahaddin", "saladin"] },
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

/** «حي الجامعة شارع الربيع»: the quarter says where, the street helps when the quarter is in many places. */
const STREET = normalizeArabic("شارع");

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

function segmentsOf(text: string): Word[][] {
  return text
    .split(SEPARATORS)
    .map((part) =>
      (part ?? "")
        .split(/\s+/)
        .filter(Boolean)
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
  /** The words that may name a place, for the places list. */
  where: string;
  /** The street, from «شارع» on; "" when none is named or it is all there is (then it is `where`). */
  street: string;
  /** What the house is near, in the customer's words: «قرب ساحة الحرية». */
  landmark: string | null;
  /** Whether the text says more than a governorate: a driver cannot find «بغداد». */
  tellsMore: boolean;
}

const LANDMARK_LENGTH = 60;

export function readAddress(text: string): AddressReading {
  const place: Word[][] = [];
  const near: Word[][] = [];
  for (const words of segmentsOf(text)) {
    // «أمام» is "in front of"; with the article («شارع الإمام علي») it is a name.
    const cut = words.findIndex((w) => NEAR_WORDS.has(w.plain));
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
    where: areas.join(" "),
    street: streets.join(" "),
    landmark: landmark ? landmark.slice(0, LANDMARK_LENGTH) : null,
    tellsMore: letters.length >= 3,
  };
}

/** One row of iraq_find_address. */
export interface FoundPlace {
  governorate_code: string;
  /** The place as our list writes it; null when only a whole district was named. */
  place: string | null;
  district: string | null;
  /** exact | contains | fuzzy | district (the text names a whole district). */
  confidence: string;
  /** Matched in `street`, not in `where`. */
  in_street: boolean;
  /** The words it matched, counted through `where` then `street`, and their letters. Null when the governorate was given. */
  first_word: number | null;
  words: number | null;
  chars: number | null;
}

export type AddressAnswer =
  | {
      state: "found";
      governorate: GovernorateCode;
      /** «بغداد» or «الموصل»: as the customer calls it. */
      governorateName: string;
      /** «الكرادة», null when only the governorate is known. */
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

/**
 * «الكراده - كمب سارة» as people read it: of «حي العباس/ حي العامل» the one the
 * customer said, with the «ال» they wrote when our list leaves it out.
 */
function placeName(row: FoundPlace, code: GovernorateCode, said: string): string | null {
  const told = said.split(" ").filter(Boolean);
  const heard = new Set(told.map(fold));
  const [words] = (row.place ?? row.district ?? "")
    .replace(/\s*[-–]\s*/g, " ")
    .split("/")
    .map((name) => name.split(/\s+/).filter(Boolean))
    .filter((name) => name.length > 0)
    .sort((a, b) => b.filter((w) => heard.has(fold(w))).length - a.filter((w) => heard.has(fold(w))).length);
  if (!words) return null;
  const article = `ال${words[0]}`;
  if (told.some((w) => normalizeArabic(w) === normalizeArabic(article))) words[0] = article;
  if (KURDISH.includes(code)) return words.join(" ");
  return words.map((w) => (/^[\u0621-\u064a]{3,}$/.test(w) && w.endsWith("ه") && !w.endsWith("الله") ? `${w.slice(0, -1)}ة` : w)).join(" ");
}

/**
 * District names that say little on their own: «العامرية» is a district by
 * الفلوجة and the best known quarter of بغداد, «الغدير» a municipality of بغداد
 * and a quarter in five governorates. Every other district name means the
 * district («الكاظمية»), even when a small quarter elsewhere carries it.
 */
const SHARED_DISTRICT_NAMES = new Set(["العامرية", "الغدير", "الحسينية", "الموفقية", "الإصلاح"].map(fold));
/** What naming a whole district is worth, in matched letters: more than any quarter's name. */
const DISTRICT_WEIGHT = 20;
const OPTIONS_SHOWN = 6;
/** Roughly by how many people live there: which governorate to offer first when a name says nothing. */
const BY_PEOPLE: readonly GovernorateCode[] = ["BG", "NI", "BA", "ER", "SU", "DQ", "BB", "AN", "DI", "NA", "KI", "SA", "WA", "KE", "DH", "QA", "MA", "MU"];
const byPeople = (a: GovernorateCode, b: GovernorateCode) => BY_PEOPLE.indexOf(a) - BY_PEOPLE.indexOf(b);

interface Candidate {
  code: GovernorateCode;
  covered: Set<number>;
  /** Letters of the text its places explain. */
  chars: number;
  weight: number;
  best: FoundPlace;
}

/** The governorates the text may be in, by how much of it their places explain: «الموصل القديمة» is in one, «حي العسكري» in five. */
function candidates(places: readonly FoundPlace[]): Candidate[] {
  const byCode = new Map<GovernorateCode, Candidate>();
  // The longest name first; the quarter before the street, so the quarter is what the form shows.
  const rows = [...places].sort((a, b) => Number(a.in_street) - Number(b.in_street) || (b.chars ?? 0) - (a.chars ?? 0));
  const span = (row: FoundPlace) => ({ from: row.first_word ?? 0, to: (row.first_word ?? 0) + (row.words ?? 1) });
  // «عرصات الهندية» is a street of بغداد, not the district الهندية inside its name.
  const partOfLonger = (row: FoundPlace) =>
    rows.some((r) => (r.words ?? 1) > (row.words ?? 1) && span(r).from <= span(row).from && span(r).to >= span(row).to);
  for (const row of rows) {
    const code = resolveGovernorate(row.governorate_code)?.code;
    if (!code) continue;
    const { from, to } = span(row);
    const words = Array.from({ length: to - from }, (_, i) => from + i);
    const held = byCode.get(code);
    if (held && words.some((w) => held.covered.has(w))) continue;
    const chars = row.chars ?? 0;
    const whole = row.confidence === "district" && !SHARED_DISTRICT_NAMES.has(fold(row.district ?? "")) && !partOfLonger(row);
    const weight = chars + (whole ? DISTRICT_WEIGHT : 0);
    if (!held) byCode.set(code, { code, covered: new Set(words), chars, weight, best: row });
    else {
      for (const w of words) held.covered.add(w);
      held.chars += chars;
      held.weight += weight;
    }
  }
  return [...byCode.values()].sort((a, b) => b.weight - a.weight || byPeople(a.code, b.code));
}

/**
 * What the form shows for this address. `known` is the governorate the
 * customer already picked, or the one this browser ordered to before: it
 * settles a name that is in several, never one the text says itself.
 */
export function settleAddress(reading: AddressReading, places: readonly FoundPlace[], known: GovernorateCode | null): AddressAnswer {
  const said = `${reading.where} ${reading.street}`;
  const found = (code: GovernorateCode, row: FoundPlace | undefined): AddressAnswer => ({
    state: "found",
    governorate: code,
    governorateName: reading.governorateName || (resolveGovernorate(code)?.name ?? code),
    place: row ? placeName(row, code, said) : null,
    landmark: reading.landmark,
  });
  if (reading.governorate) return found(reading.governorate, places.find((p) => resolveGovernorate(p.governorate_code)?.code === reading.governorate));

  const ranked = candidates(places);
  const top = ranked[0];
  const maybe = ranked.find((c) => c.code === reading.maybe);
  if (maybe) return found(maybe.code, maybe.best);
  const remembered = ranked.find((c) => c.code === known);
  if (known && (!top || (remembered && remembered.chars >= Math.max(...ranked.map((c) => c.chars))))) return found(known, remembered?.best);
  if (!top) return { state: "ask", word: null, options: reading.maybe ? [reading.maybe] : [] };

  const options = ranked.filter((c) => c.weight === top.weight).map((c) => c.code);
  if (options.length === 1 && !reading.maybe) return found(top.code, top.best);
  return {
    state: "ask",
    word: placeName(top.best, top.code, said),
    options: [...(reading.maybe ? [reading.maybe] : []), ...options].slice(0, OPTIONS_SHOWN).sort(byPeople),
  };
}
