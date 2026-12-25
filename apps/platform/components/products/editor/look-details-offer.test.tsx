// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ProductAttributeDef } from "@scheniders/shared";
import { ProductAttributesSection } from "./product-attributes-section";

const shop = vi.hoisted(() => ({
    looks: [] as string[],
    defs: undefined as ProductAttributeDef[] | undefined,
    mutate: vi.fn(),
    error: vi.fn(),
}));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k, language: "ar" }), useTextDir: () => "rtl" }));
vi.mock("@/hooks/use-toast", () => ({ toast: { error: shop.error } }));
vi.mock("@/hooks/use-store-looks", () => ({ useStoreLooks: () => shop.looks }));
vi.mock("@/hooks/use-product-attributes-query", () => ({
    useAttributeDefsQuery: () => ({ data: shop.defs, refetch: vi.fn() }),
    useAddAttributeTemplateMutation: () => ({ mutate: shop.mutate, isPending: false }),
}));

const power: ProductAttributeDef = {
    id: "def-power",
    key: "power_w",
    kind: "range",
    name_i18n: { ar: "الواط مالتي" },
    range_min: 0,
    range_max: 100,
    unit_i18n: {},
    is_filterable: true,
    is_comparable: true,
    display_order: 8,
    category_ids: null,
};
/** Kept for another category, so it has no field on this product. */
const elsewhere: ProductAttributeDef = { ...power, id: "def-volt", key: "voltage_v", name_i18n: { ar: "الفولت مالتي" }, category_ids: ["cat-other"], display_order: 3 };

const changes = { values: {}, set: vi.fn(), unset: vi.fn() };
async function open(looks: string[], defs?: ProductAttributeDef[]) {
    shop.looks = looks;
    shop.defs = defs;
    render(<ProductAttributesSection changes={changes} categoryId="cat-mine" />);
    // The offer downloads on its own.
    await act(() => vi.dynamicImportSettled());
}
const offered = () => screen.queryAllByRole("button").map((b) => b.textContent);

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("the look's own details on the product page", () => {
    it("offers a car shop the ones its list lacks, under the fields it has", async () => {
        await open(["t2_livery"], [power, elsewhere]);
        expect(screen.getByText("attributes.look.offer")).toBeTruthy();
        // Not the power it words its own way, nor the voltage it keeps for another category.
        expect(offered()).toEqual(["يركب على", "المادة", "القطع"]);
    });

    it("adds the one tapped, after the shop's own", async () => {
        await open(["t2_livery"], [power, elsewhere]);
        fireEvent.click(screen.getByRole("button", { name: "يركب على" }));
        const [{ attributes, after }, { onError }] = shop.mutate.mock.calls[0];
        expect(attributes).toEqual([expect.objectContaining({ key: "fits_car", kind: "text" })]);
        expect(after).toBe(8);

        onError(new Error("offline"));
        expect(shop.error).toHaveBeenCalledWith("attributes.look.failed");
    });

    it("offers them all to a shop with no details yet", async () => {
        await open(["t2_enamel"], []);
        expect(offered()).toEqual(["السعة", "تشيل", "القوة", "الصوت", "الكفالة"]);
    });

    it("names a detail two of its looks share once", async () => {
        await open(["t2_livery", "t2_workshop"], []);
        expect(offered().filter((name) => name === "المادة")).toHaveLength(1);
    });

    it.each([
        ["a look with no details of its own", ["scheniders_original"], []],
        ["a list still on its way", ["t2_livery"], undefined],
    ])("offers nothing for %s", async (_, looks, defs) => {
        await open(looks, defs);
        expect(screen.queryByText("attributes.look.offer")).toBeNull();
        expect(offered()).toEqual([]);
    });
});
