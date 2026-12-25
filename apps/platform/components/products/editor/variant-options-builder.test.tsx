/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (key: string) => key, language: "ar" }),
    useTextDir: () => "rtl",
}));

const state: { types: string[] } = { types: [] };
vi.mock("@/hooks/use-tenant", () => ({ useBusinessTypes: () => state.types }));

import { VariantOptionsBuilder, type ProductOptionFormData } from "./variant-options-builder";

afterEach(() => {
    cleanup();
    state.types = [];
});

function renderBuilder(options: ProductOptionFormData[] = []) {
    const onChange = vi.fn();
    render(<VariantOptionsBuilder options={options} onChange={onChange} />);
    return onChange;
}

describe("VariantOptionsBuilder ready sizes and colours (B10)", () => {
    it("a clothing shop adds S to XXL in one click, as sizes with their own stock", () => {
        state.types = ["clothing"];
        const onChange = renderBuilder();
        const presets = screen.getByTestId("variant-presets");
        expect(within(presets).getByText("مقاس الحذاء")).toBeTruthy();
        fireEvent.click(within(presets).getByText("المقاس"));
        expect(onChange).toHaveBeenCalledWith([
            expect.objectContaining({ name: "المقاس", option_type: "size", values: ["S", "M", "L", "XL", "XXL"] }),
        ]);
    });

    it("colours carry their swatch", () => {
        state.types = ["clothing"];
        const onChange = renderBuilder();
        fireEvent.click(within(screen.getByTestId("variant-presets")).getByText("اللون"));
        const [added] = onChange.mock.calls[0][0] as ProductOptionFormData[];
        expect(added.values_metadata?.[0]).toEqual({ label: "أسود", hex: "#111111" });
    });

    it("a perfume shop is offered bottle sizes, not clothing sizes", () => {
        state.types = ["perfume"];
        renderBuilder();
        const presets = screen.getByTestId("variant-presets");
        expect(within(presets).getByText("الحجم")).toBeTruthy();
        expect(within(presets).queryByText("مقاس الحذاء")).toBeNull();
    });

    it("never offers a group the product already has", () => {
        state.types = ["clothing"];
        renderBuilder([{ name: "المقاس", values: ["S"], option_type: "size", values_metadata: [] }]);
        const presets = screen.getByTestId("variant-presets");
        expect(within(presets).queryByText("المقاس")).toBeNull();
        expect(within(presets).getByText("اللون")).toBeTruthy();
    });
});

describe("VariantOptionsBuilder: a size's own cm", () => {
    const fridge: ProductOptionFormData = { name: "السعة", option_type: "size", values: ["380 لتر", "500 لتر"], values_metadata: [{ label: "380 لتر", width_cm: 60, depth_cm: 65, height_cm: 180 }, { label: "500 لتر" }] };

    it("shows the size each choice has, and a ruler beside every one", () => {
        renderBuilder([fridge]);
        expect(screen.getByText("60 × 65 × 180")).toBeTruthy();
        expect(screen.getAllByRole("button", { name: /^products\.variants\.editMeasurement/ }).map((b) => b.className.includes("opacity-0"))).toEqual([false, false]);
    });

    it("keeps the cm typed for one choice on that choice", () => {
        const onChange = renderBuilder([fridge]);
        fireEvent.click(screen.getByRole("button", { name: "products.variants.editMeasurement: 500 لتر" }));
        fireEvent.change(screen.getByLabelText("products.vo.width_cm"), { target: { value: "75" } });
        const [option] = onChange.mock.calls.at(-1)![0] as ProductOptionFormData[];
        expect(option.values_metadata).toEqual([fridge.values_metadata![0], { label: "500 لتر", width_cm: 75 }]);
    });

    it("no ruler on choices that are not sizes", () => {
        renderBuilder([{ name: "اللون", option_type: "color", values: ["أسود"], values_metadata: [{ label: "أسود", hex: "#111111" }] }]);
        expect(screen.queryByRole("button", { name: /editMeasurement/ })).toBeNull();
    });
});

describe("VariantOptionsBuilder option type labels", () => {
    it("names the type through the dictionary, never a raw key or English word", () => {
        const onChange = renderBuilder([{ name: "", values: ["S"], values_metadata: [] }]);
        fireEvent.click(screen.getByText("products.variants.typeCustom"));
        fireEvent.click(screen.getByText("products.variants.typeColor"));
        // One change holds both: a second one, made from the options before it, would take the type back.
        expect(onChange.mock.calls.map((c) => (c[0] as ProductOptionFormData[])[0])).toEqual([
            { name: "products.variants.typeColor", option_type: "color", values: ["S"], values_metadata: [] },
        ]);
    });

    it("keeps the merchant's own name when the type changes", () => {
        const onChange = renderBuilder([{ name: "الذاكرة", values: ["128"], values_metadata: [] }]);
        fireEvent.click(screen.getByText("products.variants.typeCustom"));
        fireEvent.click(screen.getByText("products.variants.typeSize"));
        expect((onChange.mock.calls[0]![0] as ProductOptionFormData[])[0]).toMatchObject({ name: "الذاكرة", option_type: "size" });
    });
});
