// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { ProductPriceCard } from "./product-price-card";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k }), useTextDir: () => "ltr" }));

afterEach(cleanup);

const form = (price: number) => ({ price, compare_at_price: 0, cost: 0, is_supply: false, website_price: null }) as unknown as ProductEditorFormData;
const card = (price: number, shortPrice: React.ComponentProps<typeof ProductPriceCard>["shortPrice"], updateField = vi.fn()) =>
    render(<ProductPriceCard formData={form(price)} updateField={updateField} profitAmount={null} discountPercentage={null} showCost={false} shortPrice={shortPrice} />);

describe("ProductPriceCard: a price under 1,000", () => {
    it("offers the thousands, or keeping the number, and changes nothing on its own", () => {
        const updateField = vi.fn();
        const onKeep = vi.fn();
        card(35, { asked: false, onKeep }, updateField);
        expect(updateField).not.toHaveBeenCalled();
        expect(screen.queryByRole("alert")).toBeNull();
        fireEvent.click(screen.getByText("productEditor.price.thousands"));
        expect(updateField).toHaveBeenCalledWith("price", 35000);
        fireEvent.click(screen.getByText("productEditor.price.keepSmall"));
        expect(onKeep).toHaveBeenCalled();
    });

    it("says so out loud once a save waits on it", () => {
        card(35, { asked: true, onKeep: vi.fn() });
        expect(screen.getByRole("alert").textContent).toContain("productEditor.price.checkFirst");
    });

    it("waits until the price box is left: typing 35000 passes through 35", () => {
        card(35, { asked: false, onKeep: vi.fn() });
        const input = screen.getByLabelText("products.ed.price");
        fireEvent.focus(input);
        expect(screen.queryByText("productEditor.price.thousands")).toBeNull();
        fireEvent.blur(input);
        expect(screen.getByText("productEditor.price.thousands")).toBeTruthy();
    });

    it("shows nothing when the page has no doubt", () => {
        card(35, null);
        expect(screen.queryByText("productEditor.price.thousands")).toBeNull();
    });
});
