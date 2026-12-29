// =====================================================================
// The store's look — which template draws its header, footer and grids
// =====================================================================
// A store template with its own drawings (sections/src/looks) writes its id
// (`look_id`) on the header, the footer and every product grid. A section
// that joins the store later (the section library, a page template, a saved
// section) comes from somewhere that knows nothing of this store, so it
// takes the store's look here. Without it a new product grid stands in the
// classic design in the middle of a store that wears another.
// =====================================================================

import { z } from "zod";
import type { SectionInstance, StoreConfigV2 } from "@scheniders/shared";
import { getManifestEntry } from "@/lib/sections-manifest";

/** The look a section's settings name, if any. */
export function lookOf(base: Readonly<Record<string, unknown>> | undefined): string | undefined {
    const id = base?.look_id;
    return typeof id === "string" && id !== "" ? id : undefined;
}

/** The look a store wears; undefined for a store in the classic design. */
export function storeLookId(config: Pick<StoreConfigV2, "globals" | "pages">): string | undefined {
    const { header, footer } = config.globals ?? {};
    const parts = [header, footer, ...config.pages.flatMap((p) => p.sections)];
    for (const part of parts) {
        const id = lookOf(part?.base);
        if (id) return id;
    }
    return undefined;
}

/** Whether a look can draw this section type (the schema has `look_id`). */
function drawnByLooks(type: string): boolean {
    const schema = getManifestEntry(type)?.schema;
    return schema instanceof z.ZodObject && "look_id" in schema.shape;
}

/** `base` wearing `lookId`; without one, in the classic design. */
export function withLook(base: Readonly<Record<string, unknown>>, lookId: string | undefined): Record<string, unknown> {
    const dressed: Record<string, unknown> = { ...base, look_id: lookId };
    if (!lookId) delete dressed.look_id;
    return dressed;
}

/** A section joining the store, in the store's own look. */
export function inStoreLook(section: SectionInstance, lookId: string | undefined): SectionInstance {
    if (!drawnByLooks(section.type)) return section;
    return { ...section, base: withLook(section.base, lookId) };
}
