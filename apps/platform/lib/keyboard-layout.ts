/**
 * Text typed with the keyboard left on the other language: «hg'gfhj» is
 * «الطلبات» on an Arabic (101) layout. The keys are the same, so it can be read
 * back letter by letter.
 */
const TO_ARABIC: Readonly<Record<string, string>> = {
    q: "ض", w: "ص", e: "ث", r: "ق", t: "ف", y: "غ", u: "ع", i: "ه", o: "خ", p: "ح", "[": "ج", "]": "د",
    a: "ش", s: "س", d: "ي", f: "ب", g: "ل", h: "ا", j: "ت", k: "ن", l: "م", ";": "ك", "'": "ط",
    z: "ئ", x: "ء", c: "ؤ", v: "ر", b: "لا", n: "ى", m: "ة", ",": "و", ".": "ز", "/": "ظ", "`": "ذ",
};
const TO_LATIN: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(TO_ARABIC).map(([latin, arabic]) => [arabic, latin]));

const ARABIC_LETTER = /[ء-ي]/;

/** The same keys on the other layout, or null when there is nothing to turn (digits, or both scripts together). */
export function otherLayout(text: string): string | null {
    const lower = text.trim().toLowerCase();
    const arabic = ARABIC_LETTER.test(lower);
    if (arabic === /[a-z]/.test(lower)) return null;
    if (!arabic) return Array.from(lower, (key) => TO_ARABIC[key] ?? key).join("");
    // One key types «لا», so it is read as that key before its two letters are.
    return lower.replace(/لا|[ء-ي]/g, (letter) => TO_LATIN[letter] ?? letter);
}

/**
 * What the person most likely meant, when the text looks typed on the wrong
 * layout: Latin letters almost without vowels, or with a letter key that is
 * punctuation in English («hpl]» for «احمد»); Arabic with letters where Arabic
 * never has them. A plain name nobody has is not "corrected".
 */
export function likelyMeant(text: string): string | null {
    const other = otherLayout(text);
    if (!other || other.replace(/\s/g, "").length < 3) return null;
    const lower = text.trim().toLowerCase();
    if (ARABIC_LETTER.test(lower)) {
        return /[ةى](?=[ء-ي])|(?:^|\s)[ئؤءةى]|ثث|خخ/.test(lower) ? other : null;
    }
    const letters = lower.replace(/[^a-z]/g, "").length;
    const vowels = lower.replace(/[^aeiou]/g, "").length;
    return /[[\];,'`]/.test(lower) || vowels * 5 <= letters ? other : null;
}
