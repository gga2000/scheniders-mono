import { normalizeArabic } from "@scheniders/shared";

/**
 * Where the first searched word sits in `text`, as [start, end) in the text as
 * it is written, or null when none is there. Search folds letters that read
 * the same (ى/ي، ة/ه، أ/ا, diacritics), so the word is looked for in the
 * folded text and the place is mapped back to the written one.
 *
 * `tokens` are already folded (searchTokens from @scheniders/shared).
 */
export function matchRange(text: string, tokens: readonly string[]): [number, number] | null {
    // Fold one written letter at a time, remembering where each folded letter came from.
    let folded = "";
    const origin: number[] = [];
    for (let index = 0; index < text.length; index++) {
        const written = text[index];
        const piece = /\s/.test(written) ? " " : normalizeArabic(written);
        for (let k = 0; k < piece.length; k++) {
            folded += piece[k];
            origin.push(index);
        }
    }
    for (const token of tokens) {
        const at = token ? folded.indexOf(token) : -1;
        if (at >= 0) return [origin[at], origin[at + token.length - 1] + 1];
    }
    return null;
}
