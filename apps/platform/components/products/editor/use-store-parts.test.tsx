// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import type { ProductAttributeDef } from "@scheniders/shared";
import type { useProductEditor } from "@/hooks/use-product-editor";
import { LOOK_DETAIL_KEYS } from "@/lib/store-templates/size-looks";
import { useStoreParts } from "./use-store-parts";

const shop = vi.hoisted(() => ({ looks: [] as string[], defs: undefined as ProductAttributeDef[] | undefined }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k, language: "ar" }), useTextDir: () => "rtl" }));
vi.mock("@/hooks/use-store-looks", () => ({ useStoreLooks: () => shop.looks }));
vi.mock("@/hooks/use-page-parts", () => ({ usePageParts: () => ({ parts: undefined }) }));
vi.mock("@/hooks/use-product-attributes-query", () => ({ useAttributeDefsQuery: () => ({ data: shop.defs }) }));
vi.mock("../page-parts/use-scope-categories", () => ({ useScopeCategories: () => ({ categories: [], counts: {} }) }));
vi.mock("../page-parts/use-part-actions", () => ({ usePartActions: () => ({}) }));

const material: ProductAttributeDef = {
    id: "def-material", key: "material", kind: "text", name_i18n: { ar: "المادة" }, is_filterable: false, is_comparable: true, display_order: 1, category_ids: null,
};
const editor = {
    formData: { product_type: "physical", is_supply: false, category_id: null, description: "", feature_cards: [], variants: [], variant_options: [], part_values: {} },
    savedPartValues: {},
    updateField: vi.fn(),
} as unknown as ReturnType<typeof useProductEditor>;

/** What the closed specs part says on a product. */
function specsSay(looks: string[], defs: ProductAttributeDef[] | undefined, values: Record<string, unknown> = {}) {
    shop.looks = looks;
    shop.defs = defs;
    const { result } = renderHook(() => useStoreParts({ editor, specs: { values, set: vi.fn(), unset: vi.fn() } }));
    return result.current.parts.find((p) => p.part?.kind === "specs")?.quiet;
}

describe("the closed specs part", () => {
    it("says that the store's look has a place for the details, while the product has none", () => {
        expect(specsSay(["t2_livery"], undefined)).toBe("attributes.look.tile");
        expect(specsSay(["t2_livery"], [])).toBe("attributes.look.tile");
        expect(specsSay(["t2_livery"], [material])).toBe("attributes.look.tile");
    });

    it("counts what is filled in, once something is", () => {
        expect(specsSay(["t2_livery"], [material], { "def-material": { ar: "جلد" } })).toBe("productEditor.parts.specsCount");
    });

    it("says that there is no field when the look's details all belong to another category", () => {
        const elsewhere = LOOK_DETAIL_KEYS.t2_livery?.map((key) => ({ ...material, id: key, key, category_ids: ["another"] }));
        expect(specsSay(["t2_livery"], elsewhere)).toBe("attributes.value.noTaxonomy");
    });

    it("says what it always did on a look with no details of its own", () => {
        expect(specsSay(["scheniders_original"], undefined)).toBe("productEditor.parts.empty");
        expect(specsSay(["scheniders_original"], [])).toBe("attributes.value.noTaxonomy");
        expect(specsSay(["scheniders_original"], [material])).toBe("productEditor.parts.empty");
    });
});
