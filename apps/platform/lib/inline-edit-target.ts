// =====================================================================
// Which text a line tapped in the preview is
// =====================================================================
// The preview names the line by its section and field path. This finds it
// in the config: where it is stored (so the edit saves one field) and what
// it says in each language. Null means it cannot be typed on the page: a
// list of paragraphs, a text the merchant shows to one audience only (the
// page shows the variant's words, the edit would change the others), or a
// header or footer the shop has not made its own yet. The tap opens the
// section's form at that field instead, which edits all of those.
// =====================================================================

import {
    activePageSections,
    customPageIndexById,
    type EditTarget,
    type GlobalSections,
    type LocaleCode,
    type SectionInstance,
    type StoreConfigV2,
} from "@scheniders/shared";
import { parsePathSegments } from "./editor-shell-utils";

export interface InlineEditTarget {
    /** Path of the text in the config, without its language. */
    path: (string | number)[];
    values: Partial<Record<LocaleCode, string>>;
}

const GLOBAL_SLOTS = ["promo_bar", "header", "footer"] as const satisfies readonly (keyof GlobalSections)[];

function readAt(root: unknown, path: readonly (string | number)[]): unknown {
    let cur: unknown = root;
    for (const key of path) {
        if (cur === null || typeof cur !== "object") return undefined;
        cur = (cur as Record<string | number, unknown>)[key];
    }
    return cur;
}

function findSection(
    config: StoreConfigV2,
    target: EditTarget,
    sectionId: string,
): { path: (string | number)[]; section: SectionInstance } | null {
    for (const slot of GLOBAL_SLOTS) {
        const section = config.globals?.[slot];
        if (section?.id === sectionId) return { path: ["globals", slot], section };
    }
    const custom = target.kind === "custom";
    const page = custom
        ? customPageIndexById(config.custom_pages, target.id)
        : config.pages.findIndex((p) => p.page_id === target.page_id);
    const sections = activePageSections(config, target);
    const index = sections.findIndex((s) => s.id === sectionId);
    if (page < 0 || index < 0) return null;
    return {
        path: [custom ? "custom_pages" : "pages", page, "sections", index],
        section: sections[index],
    };
}

export function inlineEditTarget(
    config: StoreConfigV2,
    target: EditTarget,
    sectionId: string,
    fieldPath: string,
): InlineEditTarget | null {
    const found = findSection(config, target, sectionId);
    const field = parsePathSegments(fieldPath);
    if (!found || field.length === 0) return null;
    if (found.section.variants?.some((v) => readAt(v.override, field) !== undefined)) return null;
    const text = readAt(found.section.base, field);
    // An item of a list must be there already; a plain field may be unset.
    const holder = readAt(found.section.base, field.slice(0, -1));
    if (holder === null || typeof holder !== "object") return null;
    if (text !== undefined && text !== null) {
        if (typeof text !== "object" || Array.isArray(text)) return null;
        if (Object.values(text).some((v) => v !== undefined && v !== null && typeof v !== "string")) return null;
    }
    return {
        path: [...found.path, "base", ...field],
        values: { ...(text as Partial<Record<LocaleCode, string>> | undefined) },
    };
}

/** The form field that holds a tapped line; for a line of a list's item, the list. */
export function formFieldOf(fieldPath: string): string | null {
    const path = parsePathSegments(fieldPath);
    const item = path.findIndex((key) => typeof key === "number");
    const key = item > 0 ? path[item - 1] : path.at(-1);
    return typeof key === "string" ? key : null;
}
