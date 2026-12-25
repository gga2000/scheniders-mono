import { normalizeIraqiMobile } from "@scheniders/shared";
import { otherLayout } from "@/lib/keyboard-layout";
import { formatPhoneGrouped } from "@/lib/order-utils";
import { matchQuickFind, orderForPhone, quickFindStart, type QuickFindEntry } from "@/lib/quick-find";
import { entryRow, resultRow, type SearchCategory, type SearchResult, type SearchRow, type Translate } from "./search-rows";

interface Listed {
    /** What was typed, without the spaces around it. */
    typed: string;
    category: SearchCategory;
    /** What this person may open: actions, pages, statuses and settings. */
    places: readonly QuickFindEntry[];
    /** What they opened last. */
    recents: readonly SearchRow[];
    results: readonly SearchResult[];
    t: Translate;
}

/**
 * Every line of the list, top to bottom. Before anything is typed: what was
 * opened last, then the daily places. After: places are in the browser already,
 * so they show at once. The ones named by what was typed stand above the orders
 * found; those that only share a keyword with it go under them.
 */
export function listRows({ typed, category, places, recents, results, t }: Listed): SearchRow[] {
    if (!typed) {
        return [
            ...recents.map((row): SearchRow => ({ ...row, key: `recent-${row.key}`, group: "recent", sure: true })),
            ...quickFindStart(places).map((entry) => entryRow(entry, "goTo", true)),
        ];
    }
    const rows = results.map(resultRow);
    if (category !== "all") return rows;
    const found = matchQuickFind(typed, places, t);
    // A page typed with the keyboard on the other language.
    const turned = found.length === 0 && results.length === 0 ? otherLayout(typed) : null;
    const phone = places.some((entry) => entry.id === "new-order") ? normalizeIraqiMobile(typed) : null;
    return [
        ...found.filter((m) => m.strong).map((m) => entryRow(m.entry, "places", true)),
        ...rows,
        ...found.filter((m) => !m.strong).map((m) => entryRow(m.entry, "places", false)),
        ...(turned && turned.length > 2 ? matchQuickFind(turned, places, t).map((m) => entryRow(m.entry, "places", false)) : []),
        ...(phone ? [entryRow(orderForPhone(phone, formatPhoneGrouped(phone)), "places", false)] : []),
    ];
}
