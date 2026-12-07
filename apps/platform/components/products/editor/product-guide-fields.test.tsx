// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { ProductDailyCard } from "./product-daily-card";
import { ProductPricingSection } from "./product-pricing-section";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k, language: "en" }), useTextDir: () => "ltr" }));
vi.mock("@/hooks/use-tenant", () => ({ useBusinessTypes: () => [] }));
vi.mock("@/components/voice/voice-mic-button", () => ({ VoiceMicButton: () => null }));
vi.mock("@/components/products/category-combobox", () => ({ CategoryCombobox: () => <div data-testid="category" /> }));
vi.mock("./product-media-section", () => ({ ProductMediaSection: () => <div data-guide="product-media" /> }));

afterEach(cleanup);

const form = {
    name: "",
    short_name: "",
    sku: "",
    description: "",
    short_description: "",
    price: 0,
    compare_at_price: 0,
    cost: 0,
    stock_quantity: 0,
    low_stock_threshold: 5,
    variants: [] as ProductEditorFormData["variants"],
    product_type: "physical",
    category_id: null,
    is_supply: false,
} as ProductEditorFormData;

/** The setup guide's light holds the one field it asks for, not the box around it (Ali, 28 Nov). */
const lit = (container: HTMLElement, id: string): Element => {
    const el = container.querySelector(`[data-guide="${id}"]`);
    if (!el) throw new Error(`no [data-guide="${id}"]`);
    return el;
};

function daily(overrides: Partial<Parameters<typeof ProductDailyCard>[0]> = {}) {
    return render(
        <ProductDailyCard
            formData={form}
            updateField={vi.fn()}
            profitMargin={null}
            profitAmount={null}
            discountPercentage={null}
            showCost
            guideFocus={false}
            columnsClass=""
            readOnly={false}
            {...overrides}
        />,
    );
}

describe("first product walk: the light sits on one field", () => {
    it("name: the name input only", () => {
        const { container } = daily();
        const el = lit(container, "product-name");
        expect(el.querySelector("#product-name")).toBeTruthy();
        expect(el.querySelector("#product-price")).toBeNull();
    });

    it("price: the selling price only", () => {
        const { container } = render(
            <ProductPricingSection formData={form} updateField={vi.fn()} profitMargin={null} profitAmount={null} discountPercentage={null} />,
        );
        const el = lit(container, "product-price");
        expect(el.querySelector("#product-price")).toBeTruthy();
        expect(el.querySelector("#product-compare-at")).toBeNull();
        expect(el.querySelector("#product-cost")).toBeNull();
    });

    it("every field the guide asks for sits in the first block", () => {
        const { container } = daily({ guideFocus: true });
        for (const id of ["product-name", "product-media", "product-price", "product-stock"]) lit(container, id);
        // Category waits until after the first product.
        expect(container.querySelector('[data-testid="category"]')).toBeNull();
    });
});

describe("daily block", () => {
    it("holds name, price, before-discount price, cost, stock and category", () => {
        const { container } = daily();
        for (const id of ["product-name", "product-price", "product-compare-at", "product-cost", "product-stock"]) {
            expect(container.querySelector(`#${id}`)).toBeTruthy();
        }
        expect(container.querySelector('[data-testid="category"]')).toBeTruthy();
    });

    it("a viewer reads every field but cannot type", () => {
        const { container } = daily({ readOnly: true });
        expect((container.querySelector("fieldset") as HTMLFieldSetElement).disabled).toBe(true);
    });

    it("a digital product has no stock to count", () => {
        const { container } = daily({ formData: { ...form, product_type: "digital" } });
        expect(container.querySelector("#product-stock")).toBeNull();
    });
});
