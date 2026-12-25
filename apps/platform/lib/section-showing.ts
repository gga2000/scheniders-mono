// =====================================================================
// Why a section isn't showing
// =====================================================================
// A section leaves the store's page when its settings are not complete, or
// when the shop has nothing for it to draw. The store editor lists it all
// the same, so without a word the merchant sees a section that is on, and a
// page without it. This is where the editor learns which sections those
// are, and why.
// =====================================================================

import type { LocaleCode, SectionInstance } from "@scheniders/shared";
import { parseSectionProps, type SectionNeeds } from "@scheniders/sections";
import { baseAsShown, getManifestEntry } from "@/lib/sections-manifest";
import { resolveFieldLabel } from "@/lib/section-field-meta";

export type NotShowing =
    /** Some of its settings are missing or out of their limits. */
    | { why: "unfinished"; fields: { key: string; item?: number }[] }
    /** Its settings are fine and it still draws nothing. `waitsFor` is
     *  "shop" when the merchant can change that for the whole store. */
    | { why: "empty"; needs: SectionNeeds | null; waitsFor: "shop" | "product" | "moment" };

/** The setting a schema issue is about: `slides.1.headline_i18n.ar` is the
 *  headline of the second slide. */
function settingAt(path: readonly PropertyKey[]): { key: string; item?: number } | null {
    const key = path.findLast((step) => typeof step === "string" && !["en", "ar", "ku"].includes(step));
    if (typeof key !== "string") return null;
    const item = path.findLast((step) => typeof step === "number");
    return typeof item === "number" ? { key, item: item + 1 } : { key };
}

function unfinishedSettings(section: SectionInstance): { key: string; item?: number }[] | null {
    const entry = getManifestEntry(section.type);
    if (!entry) return null;
    const read = parseSectionProps(entry.schema, baseAsShown(section.type, section.base));
    if (read.success) return null;
    const settings = read.error.issues.flatMap((issue) => settingAt(issue.path) ?? []);
    return settings.filter((s, i) => settings.findIndex((o) => o.key === s.key && o.item === s.item) === i);
}

/**
 * The sections on a page that shoppers don't see although they are switched
 * on, by id. `undrawn` holds the ids the preview drew at no height at all; a
 * section it has not measured yet is left alone.
 */
export function sectionsNotShowing(
    sections: readonly SectionInstance[],
    undrawn: ReadonlySet<string>,
    { onProductPage }: { onProductPage: boolean },
): ReadonlyMap<string, NotShowing> {
    const found = new Map<string, NotShowing>();
    for (const section of sections) {
        const entry = getManifestEntry(section.type);
        if (!entry || !section.enabled) continue;
        const fields = unfinishedSettings(section);
        if (fields) {
            found.set(section.id, { why: "unfinished", fields });
        } else if (undrawn.has(section.id) && !entry.overlay) {
            const needs = entry.showsWhen ?? null;
            // On a product's page a section comes and goes with the product
            // the preview happens to show, unless it says the shop lacks it.
            const byProduct = onProductPage && (needs?.perProduct ?? !needs);
            const waitsFor = needs?.waitsFor ?? (byProduct ? "product" : "shop");
            found.set(section.id, { why: "empty", needs, waitsFor });
        }
    }
    return found;
}

/** The merchant has something to do about it (the other reasons are how the
 *  section is meant to work). */
export function needsMerchant(state: NotShowing): boolean {
    return state.why === "unfinished" || state.waitsFor === "shop";
}

/** The first few missing settings in the editor's own names for them. */
export function unfinishedLabels(sectionType: string, fields: readonly { key: string; item?: number }[], locale: LocaleCode): string {
    const names = fields.map(({ key, item }) => {
        const label = resolveFieldLabel(sectionType, key, locale);
        return item === undefined ? label : `${label} (${item})`;
    });
    return names.slice(0, 3).join(locale === "en" ? ", " : "، ");
}
