import { normalizeArabic } from "@scheniders/shared/arabic-search";

export interface TextPart {
    text: string;
    hit: boolean;
}

/** The text folded the way search folds it, with where each folded letter came from. */
function fold(text: string, skipSpaces: boolean): { folded: string; from: number[] } {
    let folded = "";
    const from: number[] = [];
    let at = 0;
    for (const char of text) {
        const letters = /\s/.test(char) ? (skipSpaces ? "" : " ") : normalizeArabic(char);
        for (const letter of letters) {
            folded += letter;
            from.push(at);
        }
        at += char.length;
    }
    return { folded, from };
}

/**
 * Splits `text` into the parts the query found and the rest, so a row can show
 * why it is there. «احمد» marks «أحمد», and 07701112222 marks a phone shown in
 * groups of digits.
 */
export function markMatches(text: string, query: string): TextPart[] {
    const plain = [{ text, hit: false }];
    const wanted = normalizeArabic(query);
    if (!text || !wanted) return plain;

    const digits = wanted.replace(/[\s+#-]/g, "");
    const isNumber = /^\d+$/.test(digits);
    // A phone is stored from its 0; a merchant may paste it with the country code.
    const words = isNumber ? [digits.replace(/^(?:00)?964(?=7)/, "")] : wanted.split(" ").filter((w, _, all) => w.length > 1 || all.length === 1);
    const { folded, from } = fold(text, isNumber);

    const marked = new Set<number>();
    for (const word of words) {
        for (let i = folded.indexOf(word); i >= 0; i = folded.indexOf(word, i + word.length)) {
            for (let at = from[i]; at <= from[i + word.length - 1]; at++) marked.add(at);
        }
    }
    if (marked.size === 0) return plain;

    const parts: TextPart[] = [];
    for (let at = 0; at < text.length; at++) {
        const hit = marked.has(at);
        const last = parts.at(-1);
        if (last && last.hit === hit) last.text += text[at];
        else parts.push({ text: text[at], hit });
    }
    return parts;
}
