import { describe, expect, it } from "vitest";
import type { SectionInstance, StoreConfigV2 } from "@scheniders/shared";
import { applyTemplate, PAGE_TEMPLATES } from "./page-templates";
import { getManifestEntry } from "./sections-manifest";
import { buildStarterStoreConfigV2 } from "./starter-store";
import { inStoreLook, storeLookId, withLook } from "./store-look";

const shop = (templateId: string): StoreConfigV2 => buildStarterStoreConfigV2({ templateId, industryId: "إلكترونيات", businessName: "متجر" });

/** A section as the library builds it: the definition's own defaults. */
function fromLibrary(type: string): SectionInstance {
    const entry = getManifestEntry(type);
    if (!entry) throw new Error(`no section ${type}`);
    return { id: `new-${type}`, type, enabled: true, base: structuredClone(entry.defaultProps) as Record<string, unknown> };
}

describe("the look a store wears", () => {
    it("is the one its template drew the header with, and none in the classic design", () => {
        expect(storeLookId(shop("t2_volt"))).toBe("t2_volt");
        expect(storeLookId(shop("scheniders_original"))).toBeUndefined();
    });

    it("is still known when the header lost it", () => {
        const cfg = shop("t2_enamel");
        const { header, footer } = cfg.globals;
        if (!header || !footer) throw new Error("no header or footer");
        cfg.globals = { ...cfg.globals, header: { ...header, base: withLook(header.base, undefined) } };
        expect(storeLookId(cfg)).toBe("t2_enamel");
        cfg.globals = { ...cfg.globals, footer: { ...footer, base: withLook(footer.base, undefined) } };
        expect(storeLookId(cfg)).toBe("t2_enamel");
    });
});

describe("a section joining the store", () => {
    it("is drawn in the store's look when a look can draw it", () => {
        expect(inStoreLook(fromLibrary("product_grid"), "t2_volt").base.look_id).toBe("t2_volt");
        expect(inStoreLook(fromLibrary("site_header"), "t2_volt").base.look_id).toBe("t2_volt");
        // No look draws this one: it joins as it is.
        const strip = fromLibrary("trust_strip");
        expect(inStoreLook(strip, "t2_volt")).toBe(strip);
    });

    it("saved from another look, wears this store's, or none", () => {
        const saved = fromLibrary("product_grid");
        saved.base.look_id = "t1_outfit";
        expect(inStoreLook(saved, "t2_volt").base.look_id).toBe("t2_volt");
        expect(inStoreLook(saved, undefined).base).not.toHaveProperty("look_id");
        // The saved section itself is left alone.
        expect(saved.base.look_id).toBe("t1_outfit");
    });

    it("comes with a page template in the store's look", () => {
        const grids = PAGE_TEMPLATES.flatMap((t) => applyTemplate(t))
            .map((s) => inStoreLook(s, "t2_livery"))
            .filter((s) => s.type === "product_grid");
        expect(grids.length).toBeGreaterThan(0);
        for (const g of grids) expect(g.base.look_id).toBe("t2_livery");
    });
});
