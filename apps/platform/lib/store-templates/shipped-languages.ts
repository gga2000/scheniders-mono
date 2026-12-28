// =====================================================================
// A stored text beside the text the platform ships today
// =====================================================================
// A store keeps the words it was opened with. When the platform's words gain
// a language (Kurdish, December 2026), an older store still holds them
// without it, and that alone must not read as the merchant's own change: a
// text that says the platform's words in every language it has is the
// platform's text.
// =====================================================================

import type { I18nString } from "@scheniders/shared";

const LANGUAGES: readonly string[] = ["ar", "en", "ku"];

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is I18nString {
    if (!isRecord(value)) return false;
    const entries = Object.entries(value);
    return entries.length > 0 && entries.every(([language, words]) => LANGUAGES.includes(language) && typeof words === "string");
}

/** `stored`, with every text that only lacks a language the platform's text
 *  has gained since read as the platform's text. Lists are read item by item. */
export function withShippedLanguages(stored: unknown, shipped: unknown): unknown {
    if (Array.isArray(stored) && Array.isArray(shipped)) return stored.map((item, i) => withShippedLanguages(item, shipped[i]));
    if (isText(stored) && isText(shipped)) {
        return !stored.ku && shipped.ku && stored.ar === shipped.ar && stored.en === shipped.en ? shipped : stored;
    }
    if (isRecord(stored) && isRecord(shipped)) {
        return Object.fromEntries(Object.entries(stored).map(([key, value]) => [key, withShippedLanguages(value, shipped[key])]));
    }
    return stored;
}
