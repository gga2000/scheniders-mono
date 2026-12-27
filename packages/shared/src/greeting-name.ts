/**
 * The name a message to a customer greets by. Orders are saved with whatever
 * was typed, or with a stand-in when nothing was: the abandoned cart cards
 * write «بدون اسم», and «هلا بدون» must never reach a customer.
 */

/** First words of a stand-in for a name nobody gave: «بدون اسم», «زبون», «Unknown». */
const STAND_IN: ReadonlySet<string> = new Set([
    "بدون", "بلا", "زبون", "زبونة", "الزبون", "الزبونة", "عميل", "العميل", "مجهول", "مجهولة",
    "unknown", "no", "none", "customer", "guest",
]);

/** Say nothing alone, so the next word comes along: «أبو علي», «عبد الله», «د. أحمد», «شركة النور». */
const NEEDS_NEXT: ReadonlySet<string> = new Set([
    "ابو", "أبو", "ابا", "أبا", "ام", "أم", "عبد", "بن", "ابن", "بنت", "ذو", "ال", "آل",
    "د.", "م.", "أ.", "ا.",
    "شركة", "مكتب", "محل", "معرض", "مركز", "صيدلية", "عيادة", "مطعم", "بيت",
]);

/** Titles: with the name when there is one, fine alone («هلا دكتور»). */
const TITLE: ReadonlySet<string> = new Set([
    "سيد", "السيد", "سيدة", "السيدة", "شيخ", "الشيخ", "حجي", "الحجي", "حاج", "الحاج", "حجية", "الحجية", "ست", "الست",
    "دكتور", "الدكتور", "دكتورة", "الدكتورة", "مهندس", "المهندس", "مهندسة", "المهندسة", "استاذ", "أستاذ", "الاستاذ", "الأستاذ",
    "dr", "mr", "mrs",
]);

/** Direction marks, emoji and ornaments that come along with a pasted name. A zero-width non-joiner belongs to Kurdish spelling. */
const ORNAMENT = /(?!\u200c)[\p{C}\p{S}\p{Extended_Pictographic}\ufe0f]/gu;
/** «د.عبد الله», «م/ علي»: a title of one letter, written onto the name. */
const LETTER_TITLE = /(^|\s)([دمأا])\s*[./]\s*/g;
const BETWEEN_WORDS = /[\s()[\]{}«»"،,؛;:*\\/!?؟—–]+/;
/** A word that can be a name. A user name («bro_ah0», «s.h.air») or a phone is not one. */
const NAME_WORD = /^[\p{L}\p{M}][\p{L}\p{M}\u200c'’-]+$/u;

function wordsOf(saved: string | null | undefined): string[] {
    return (saved ?? "")
        .replace(/\s+/g, " ")
        .replace(ORNAMENT, "")
        .replace(LETTER_TITLE, "$1$2. ")
        .split(BETWEEN_WORDS)
        .filter((word) => /[^.\-]/.test(word));
}

/** Nobody gave a name: nothing saved, a dash, or a stand-in. */
export function isNoName(saved: string | null | undefined): boolean {
    const [first] = wordsOf(saved);
    return first === undefined || STAND_IN.has(first.toLowerCase());
}

/** The first name as a person would say it, or "" when there is none to greet by. */
export function greetingName(saved: string | null | undefined): string {
    if (isNoName(saved)) return "";
    const words = wordsOf(saved);
    let last = 0;
    while (last < words.length - 1 && (NEEDS_NEXT.has(words[last]) || TITLE.has(words[last].toLowerCase()))) last++;
    const name = words[last].replace(/[.-]+$/, "");
    return NEEDS_NEXT.has(words[last]) || !NAME_WORD.test(name) ? "" : [...words.slice(0, last), name].join(" ");
}

/** The whole saved name when somebody gave one, "" for a stand-in: for a message that says the name as it was saved. */
export function savedName(saved: string | null | undefined): string {
    return isNoName(saved) ? "" : (saved ?? "").trim();
}

/** «مرحباً علي حسن», as the order pages open a chat; «مرحباً» alone when nobody gave a name. Arabic: the customer's language. */
export function helloByName(saved: string | null | undefined): string {
    const name = savedName(saved);
    return name ? `مرحباً ${name}` : "مرحباً";
}

/** Fills `{name}` in a message. With no name to say, the space before it goes too: «هلا، …», never «هلا ، …». */
export function fillName(message: string, name: string): string {
    return name ? message.replaceAll("{name}", () => name) : message.replace(/[ \t]*\{name\}/g, "").trimStart();
}
