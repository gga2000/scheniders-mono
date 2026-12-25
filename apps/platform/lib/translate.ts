import type { Locale } from "@/lib/i18n";

/**
 * Fills `{name}` slots. A numeric `count` is written with thousands separators
 * («5,431 طلباً»), the same grouping as money and every other count on screen,
 * and a true minus sign («−55 قطعة», as on the stock chip); other numbers
 * (years, ids) are written as given.
 */
export function interpolate(template: string, vars?: Record<string, string | number>): string {
    if (!vars) return template;
    return template.replace(/\{(\w+)\}/g, (_, k) => {
        const v = vars[k];
        if (v === undefined) return `{${k}}`;
        return k === "count" && typeof v === "number" ? v.toLocaleString("en-US").replace("-", "\u2212") : String(v);
    });
}

/** One PluralRules per language: "one", "two", "few", "many", "zero" or "other" for a count. */
const PLURAL_RULES: Record<Locale, Intl.PluralRules> = {
    en: new Intl.PluralRules("en"),
    ar: new Intl.PluralRules("ar"),
};

/**
 * The text for `key`. When the call passes a numeric `count`, the language's
 * plural form for it is used if the dictionary has one: `<key>.one` ("1 order",
 * not "1 orders"), and for Arabic also `<key>.two` (the dual), `<key>.few`
 * (3–10, plural noun) and `<key>.many` (11–99, singular accusative). A count
 * of 0 takes `<key>.zero` in every language ("none finished yet", not
 * "0 finished"), although English grammar files 0 under "other". The plain
 * `<key>` is the "other" form and the fallback, so a language that needs no
 * separate form simply omits the entry.
 */
export function lookup(
    dict: Record<string, string>,
    language: Locale,
    key: string,
    vars: Record<string, string | number> | undefined,
): string | undefined {
    const count = vars?.count;
    const category = typeof count !== "number" ? "other"
        : count === 0 ? "zero"
        : PLURAL_RULES[language].select(count);
    const form = category === "other" ? undefined : dict[`${key}.${category}`];
    return form ?? dict[key];
}
