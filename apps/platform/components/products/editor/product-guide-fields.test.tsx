// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { ProductMainCard } from "./product-main-card";
import { ProductPriceCard } from "./product-price-card";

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

function main(overrides: Partial<Parameters<typeof ProductMainCard>[0]> = {}) {
    return render(<ProductMainCard formData={form} updateField={vi.fn()} guideFocus={false} readOnly={false} {...overrides} />);
}

function price(overrides: Partial<Parameters<typeof ProductPriceCard>[0]> = {}) {
    return render(<ProductPriceCard formData={form} updateField={vi.fn()} profitAmount={null} discountPercentage={null} showCost {...overrides} />);
}

describe("first product walk: the light sits on one field", () => {
    it("name: the name box only", () => {
        const { container } = main();
        const el = lit(container, "product-name");
        expect(el.querySelector("#product-name")).toBeTruthy();
        expect(el.querySelector("#product-short-description")).toBeNull();
    });

    it("price: the selling price only", () => {
        const { container } = price();
        const el = lit(container, "product-price");
        expect(el.querySelector("#product-price")).toBeTruthy();
        expect(el.querySelector("#product-compare-at")).toBeNull();
        expect(el.querySelector("#product-cost")).toBeNull();
    });

    it("the guide's product card holds photo and name, and category waits until after the first product", () => {
        const { container } = main({ guideFocus: true });
        for (const id of ["product-name", "product-media"]) lit(container, id);
        expect(container.querySelector('[data-testid="category"]')).toBeNull();
        expect(container.querySelector("#product-short-description")).toBeNull();
    });
});

describe("product card", () => {
    it("holds the name, the category beside it and the short line", () => {
        const { container } = main();
        expect(container.querySelector("#product-name")).toBeTruthy();
        expect(container.querySelector("#product-short-description")).toBeTruthy();
        expect(container.querySelector('[data-testid="category"]')).toBeTruthy();
    });

    it("a viewer reads every field but cannot type", () => {
        const { container } = main({ readOnly: true });
        expect((container.querySelector("fieldset") as HTMLFieldSetElement).disabled).toBe(true);
    });
});

describe("price card", () => {
    it("folds before-discount and cost into one line, and opens them with a click", () => {
        const { container } = price({ formData: { ...form, price: 25000, compare_at_price: 30000, cost: 9000 } });
        expect(container.querySelector("#product-compare-at")).toBeNull();
        expect(screen.getByText("productEditor.price.summary")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { expanded: false }));
        expect(container.querySelector("#product-compare-at")).toBeTruthy();
        expect(container.querySelector("#product-cost")).toBeTruthy();
    });

    it("a member who cannot see cost never gets the cost box", () => {
        const { container } = price({ showCost: false });
        fireEvent.click(screen.getByRole("button", { expanded: false }));
        expect(container.querySelector("#product-compare-at")).toBeTruthy();
        expect(container.querySelector("#product-cost")).toBeNull();
    });
});
