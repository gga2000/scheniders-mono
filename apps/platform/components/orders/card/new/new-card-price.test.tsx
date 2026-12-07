/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, renderHook, cleanup } from "@testing-library/react";
import type { Order } from "@/lib/supabase";
import { translations } from "@/lib/i18n";

function t(key: string, vars?: Record<string, string | number>): string {
    const text = translations.ar[key] ?? key;
    return vars ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole)) : text;
}

vi.mock("@/components/providers/orders-provider", () => ({
    useOrdersContext: () => ({ updateOrder: async () => ({ success: true }) }),
}));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t, language: "ar" }) }));
vi.mock("@/hooks/use-status-label", () => ({ useStatusLabel: () => () => "" }));
vi.mock("@/hooks/use-auto-send-status", () => ({ useAutoSendStatus: () => ({ data: undefined }) }));

import { useOrderCardModel } from "../use-order-card-model";
import { NewCardPrice, discountPercent } from "./new-card-price";

afterEach(cleanup);

const base = { id: "o1", customer_name: "Test", status: "new", items: [], payment_status: "cod" };

function renderPrice(order: Partial<Order>) {
    const { result } = renderHook(() =>
        useOrderCardModel({
            order: { ...base, ...order } as unknown as Order,
            loadingId: null,
            onStatusUpdate: () => {},
            onViewDetails: () => {},
        }),
    );
    return render(<NewCardPrice m={result.current} />).container;
}

const plain = (node: Element) => (node.textContent ?? "").replace(/[⁦-⁩]/g, "");

describe("discountPercent", () => {
    it("rounds to a whole percent and never shows 0% or 100%", () => {
        expect(discountPercent(56000, 1000)).toBe(2);
        expect(discountPercent(111000, 3000)).toBe(3);
        expect(discountPercent(1000000, 100)).toBe(1);
        expect(discountPercent(1000, 1000)).toBe(99);
    });
    it("shows nothing without a price before the discount", () => {
        expect(discountPercent(null, 1000)).toBe(0);
        expect(discountPercent(0, 1000)).toBe(0);
        expect(discountPercent(50000, 0)).toBe(0);
    });
});

describe("the new card's money", () => {
    it("puts the %-pill left of the struck price, the total alone, the amount under it", () => {
        const card = renderPrice({ order_id: "1", price: 55000, discount_amount: 1000 });
        const was = card.querySelector('[data-card-price-part="was"]');
        expect(was).not.toBeNull();
        expect(plain(was!)).toMatch(/−2%.*56,000/);
        expect(plain(card.querySelector('[data-card-price-part="total"]')!)).toContain("55,000");
        expect(plain(card.querySelector('[data-card-price-part="saved"]')!)).toContain("1,000");
    });
    it("shows only the total when there is no discount", () => {
        const card = renderPrice({ order_id: "2", price: 36750 });
        expect(card.querySelector('[data-card-price-part="was"]')).toBeNull();
        expect(card.querySelector('[data-card-price-part="saved"]')).toBeNull();
        expect(plain(card)).toContain("36,750");
    });
    it("says paid on a paid order", () => {
        const card = renderPrice({ order_id: "3", price: 20000, payment_status: "paid" });
        expect(plain(card)).toContain(t("orders.card.paid"));
    });
});
