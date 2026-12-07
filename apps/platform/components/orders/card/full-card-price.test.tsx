/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, renderHook, cleanup } from "@testing-library/react";
import type { Order } from "@/lib/supabase";
import { translations } from "@/lib/i18n";

/** The Arabic dictionary with its {placeholders} filled, as the app's t() does. */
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

import { useOrderCardModel } from "./use-order-card-model";
import { FullCardPrice } from "./full-card-price";

afterEach(cleanup);

const base = { id: "o1", customer_name: "Test", status: "new", items: [], payment_status: "cod" };

function renderPrice(order: Partial<Order>, shopChargesDelivery = false) {
    const { result } = renderHook(() =>
        useOrderCardModel({
            order: { ...base, ...order } as unknown as Order,
            loadingId: null,
            onStatusUpdate: () => {},
            onViewDetails: () => {},
            shopChargesDelivery,
        }),
    );
    return render(<FullCardPrice m={result.current} />).container;
}

/** The text without the bidi isolate marks formatIQD wraps Arabic amounts in. */
const plain = (node: Element) => (node.textContent ?? "").replace(/[⁦-⁩]/g, "");

describe("the order card's total", () => {
    it("lists what the courier collects, with the delivery fee in a quiet line under it", () => {
        // 1261129001: 35,000 of items + 5,000 of delivery.
        const card = renderPrice({ order_id: "1261129001", price: 35000, delivery_fee: 5000 });
        expect(plain(card)).toContain("40,000");
        expect(plain(card)).not.toContain("35,000");
        expect(card.querySelector('[data-delivery-note="fee"]')?.textContent).toBe("شامل التوصيل 5,000");
    });

    it("strikes the pre-discount total through and keeps the discount badge", () => {
        // 1261129002: 70,000 − 7,000 (10%) = 63,000, no delivery fee.
        const card = renderPrice({ order_id: "1261129002", price: 63000, delivery_fee: 0, discount_amount: 7000 });
        const struck = card.querySelector(".line-through");
        expect(struck && plain(struck)).toContain("70,000");
        expect(plain(card)).toContain("63,000");
        expect(plain(card)).toContain("10%");
        expect(card.querySelector("[data-delivery-note]")).toBeNull();
    });

    it("keeps delivery in both amounts of a discounted order", () => {
        const card = renderPrice({ price: 63000, delivery_fee: 5000, discount_amount: 7000 });
        expect(plain(card.querySelector(".line-through") as Element)).toContain("75,000");
        expect(plain(card)).toContain("68,000");
        expect(card.querySelector('[data-delivery-note="fee"]')).not.toBeNull();
    });

    it("says free delivery on an order without a fee in a shop that charges delivery", () => {
        const card = renderPrice({ price: 35000, delivery_fee: 0 }, true);
        expect(card.querySelector('[data-delivery-note="free"]')?.textContent).toBe("توصيل مجاني");
    });

    it("says nothing about delivery in a shop whose prices include it", () => {
        const card = renderPrice({ price: 35000, delivery_fee: 0 }, false);
        expect(card.querySelector("[data-delivery-note]")).toBeNull();
    });

    it("lists a refund order as the cash handed back, without a delivery line", () => {
        const card = renderPrice({ price: -35000, delivery_fee: 5000, is_return: true }, true);
        expect(plain(card)).toContain("30,000");
        expect(card.querySelector("[data-delivery-note]")).toBeNull();
    });
});
