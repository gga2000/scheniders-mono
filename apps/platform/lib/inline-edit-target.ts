// =====================================================================
// Which text a line tapped in the preview is, and how its words are saved
// =====================================================================
// The preview names the line by its section and field path. This finds it
// in the config and says what it holds in each language, as the page shows
// it. Null means it cannot be typed on the page: not one text (a list of
// paragraphs, a number), a text the merchant shows to one audience only
// (the page shows the variant's words, the edit would change the others),
// or a header or footer the shop has not made its own yet. The tap opens
// the section's form at that field instead, which edits all of those.
// =====================================================================

import {
    activePageSections,
    customPageIndexById,
    parseFieldPath,
    readAtPath,
    setAtPath,
    type EditTarget,
    type FieldPath,
    type GlobalSections,
    type LocaleCode,
    type SectionInstance,
    type StoreConfigV2,
} from "@scheniders/shared";
import { inferField } from "@/components/store-builder-v2/auto-form-schema";
import { baseAsShown, getManifestEntry } from "./sections-manifest";

type Texts = Partial<Record<LocaleCode, string>>;

export interface ConfigPatch {
    path: (string | number)[];
    value: unknown;
}

const GLOBAL_SLOTS = ["promo_bar", "header", "footer"] as const satisfies readonly (keyof GlobalSections)[];

/** A section by its id, and where its fields are stored. */
function findSection(
    config: StoreConfigV2,
    target: EditTarget,
    sectionId: string,
): { basePath: (string | number)[]; section: SectionInstance } | null {
    for (const slot of GLOBAL_SLOTS) {
        const section = config.globals?.[slot];
        if (section?.id === sectionId) return { basePath: ["globals", slot, "base"], section };
    }
    const custom = target.kind === "custom";
    const page = custom
        ? customPageIndexById(config.custom_pages, target.id)
        : config.pages.findIndex((p) => p.page_id === target.page_id);
    const sections = activePageSections(config, target);
    const index = sections.findIndex((s) => s.id === sectionId);
    if (page < 0 || index < 0) return null;
    return {
        basePath: [custom ? "custom_pages" : "pages", page, "sections", index, "base"],
        section: sections[index],
    };
}

/** Whether the section keeps one text there, in each of the shop's languages. */
function isText(type: string, field: FieldPath): boolean {
    let schema = getManifestEntry(type)?.schema;
    for (const key of field) {
        const at = schema && inferField(schema).field;
        if (at?.kind === "array" && typeof key === "number") schema = at.element;
        else if (at?.kind === "object" && typeof key === "string") schema = at.shape[key];
        else return false;
    }
    return schema !== undefined && inferField(schema).field.kind === "i18n_string";
}

function findLine(config: StoreConfigV2, target: EditTarget, sectionId: string, fieldPath: string) {
    const found = findSection(config, target, sectionId);
    const field = parseFieldPath(fieldPath);
    if (!found || !isText(found.section.type, field)) return null;
    if (found.section.variants?.some((v) => readAtPath(v.override, field) !== undefined)) return null;
    const shown = baseAsShown(found.section.type, found.section.base);
    // An item of a list must be there already; a plain field may be unset.
    const holder = readAtPath(shown, field.slice(0, -1));
    if (holder === null || typeof holder !== "object") return null;
    return { ...found, field, shown, texts: { ...(readAtPath(shown, field) as Texts | undefined) } };
}

/** The tapped line's words as the page shows them, and what its section
 *  holds as stored (`putBackPatch`). */
export function inlineEditTarget(
    config: StoreConfigV2,
    target: EditTarget,
    sectionId: string,
    fieldPath: string,
): { values: Texts; stored: Record<string, unknown> } | null {
    const line = findLine(config, target, sectionId, fieldPath);
    return line && { values: line.texts, stored: line.section.base };
}

/** What saving the words typed on a line writes, and where. */
export function typedLinePatch(
    config: StoreConfigV2,
    target: EditTarget,
    typed: { section_id: string; field_path: string; values: Texts },
): ConfigPatch | null {
    const line = findLine(config, target, typed.section_id, typed.field_path);
    if (!line) return null;
    const words = { ...line.texts, ...typed.values };
    // A section still holding words the platform has since replaced is saved
    // whole, as its form does: on top of the words the merchant saw.
    if (line.shown !== line.section.base) {
        return { path: line.basePath, value: setAtPath(line.shown, line.field, words) };
    }
    return { path: [...line.basePath, ...line.field], value: words };
}

/** Escape: the section as it was stored when its line was opened. */
export function putBackPatch(
    config: StoreConfigV2,
    target: EditTarget,
    sectionId: string,
    stored: Record<string, unknown>,
): ConfigPatch | null {
    const found = findSection(config, target, sectionId);
    return found && { path: found.basePath, value: stored };
}

/** The form field that holds a tapped line; for a line of a list's item, the list. */
export function formFieldOf(fieldPath: string): string | null {
    const path = parseFieldPath(fieldPath);
    const item = path.findIndex((key) => typeof key === "number");
    const key = item > 0 ? path[item - 1] : path.at(-1);
    return typeof key === "string" ? key : null;
}
