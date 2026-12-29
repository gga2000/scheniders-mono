// =====================================================================
// Words the platform wrote
// =====================================================================
// A shop opens with our words in every part, and most shops keep many of
// them. When a shop changes its look, our words may give way to the new
// look's; the merchant's may not. Comparing with today's looks is not enough:
// a shop holds the words of the day it opened, and we have rewritten ours
// since. So this keeps a mark (a short hash) of every word and link our looks,
// trades and sections ever shipped, and a text without a mark is the
// merchant's.
//
// The first list was read out of the files' own history on 25 December 2026.
// Marks are only ever added:
//   pnpm exec vitest run apps/platform/lib/look-switch -u
// run it after changing a look's, a trade's or a section's starting words;
// the test beside this file fails until then.
// =====================================================================

import marks from "./platform-words.json";
import { isStarterPhoto } from "@scheniders/shared";

const MARKS: ReadonlySet<string> = new Set(marks);

/** The mark of a text: FNV-1a over it, spaces folded. */
export function wordMark(text: string): string {
    let hash = 0x811c9dc5;
    for (const char of text.trim().replace(/\s+/g, " ")) {
        hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, "0");
}

/** Did the platform write this text (or this link)? */
export function isPlatformWord(text: string): boolean {
    return MARKS.has(wordMark(text));
}

/** A photo or icon of ours: a look's or a trade's starting picture. */
export function isPlatformPhoto(url: string): boolean {
    return isStarterPhoto(url) || url.includes("/tenant-assets/store-templates/") || url.startsWith("/example-products/");
}
