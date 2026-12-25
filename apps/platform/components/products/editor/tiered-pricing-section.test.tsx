// @vitest-environment jsdom
// «سعر حسب الكمية»: every price can be read, changed and deleted by name, and an empty «أكبر كمية» is no limit.

import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TieredPricingSection, type TieredPriceFormData } from "./tiered-pricing-section";

vi.mock("@/hooks/use-language", async () => {
    const { ar } = await import("@/lib/i18n-ar");
    return { useLanguage: () => ({ language: "ar", t: (key: string, vars: Record<string, string> = {}) => (ar[key as keyof typeof ar] ?? key).replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "") }) };
});
afterEach(cleanup);

let held: TieredPriceFormData[] = [];
function Section({ start, basePrice = 45_000 }: { start: TieredPriceFormData[]; basePrice?: number }) {
    const [tiers, setTiers] = useState(start);
    const change = (next: TieredPriceFormData[]) => {
        held = next;
        setTiers(next);
    };
    return <TieredPricingSection tiers={tiers} onChange={change} basePrice={basePrice} />;
}

describe("TieredPricingSection", () => {
    it("starts with a lower price from two pieces, in an amount notes can pay", () => {
        render(<Section start={[]} basePrice={23_750} />);
        fireEvent.click(screen.getByRole("button", { name: "ضيف سعر" }));
        expect(held).toEqual([{ min_quantity: 2, max_quantity: null, price: 22_500 }]);
        fireEvent.click(screen.getByRole("button", { name: "ضيف سعر" }));
        expect(held[1]).toEqual({ min_quantity: 12, max_quantity: null, price: 20_250 });
    });

    it("reads an empty largest quantity as no limit, and says so in words", () => {
        const { container } = render(<Section start={[{ min_quantity: 2, max_quantity: null, price: 40_000 }]} />);
        const most = screen.getByLabelText<HTMLInputElement>("أكبر كمية");
        expect([most.value, most.placeholder]).toEqual(["", "بدون حد"]);
        fireEvent.change(most, { target: { value: "5" } });
        expect(held[0].max_quantity).toBe(5);
        fireEvent.change(most, { target: { value: "" } });
        expect(held[0].max_quantity).toBeNull();
        expect(container.innerHTML).not.toContain("\\u");
    });

    it("shows what each price saves, and deletes it by name", () => {
        render(<Section start={[{ min_quantity: 2, max_quantity: 4, price: 40_500 }, { min_quantity: 5, max_quantity: null, price: 36_000 }]} />);
        expect(screen.getAllByText(/^-\d+%$/).map((el) => el.textContent)).toEqual(["-10%", "-20%"]);
        expect(screen.getAllByLabelText<HTMLInputElement>("سعر القطعة (د.ع)").map((el) => el.value)).toEqual(["40,500", "36,000"]);
        fireEvent.click(screen.getAllByRole("button", { name: "احذف هذا السعر" })[0]!);
        expect(held).toEqual([{ min_quantity: 5, max_quantity: null, price: 36_000 }]);
    });

    it("marks a range that runs backwards", () => {
        render(<Section start={[{ min_quantity: 6, max_quantity: 3, price: 40_000 }]} />);
        expect(screen.getByLabelText("أكبر كمية").getAttribute("aria-invalid")).toBe("true");
    });
});
