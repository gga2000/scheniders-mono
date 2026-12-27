import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { GovernorateShippingConfig } from "@scheniders/shared";
import type { Order } from "@/types/order";
import type { OrderDetailsView } from "../order-details/use-order-details-model";

const shop = vi.hoisted(() => ({ shipping: null as GovernorateShippingConfig | null }));
vi.mock("@/hooks/use-store-shipping", () => ({ useStoreShipping: () => ({ data: shop.shipping }) }));
vi.mock("@/hooks/use-live-offers", () => ({ useLiveOffers: () => ({ live: { rules: [], groups: [] }, isError: false }) }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (key: string, vars?: Record<string, string>) => (vars ? `${key} ${Object.values(vars).join(" ")}` : key), language: "ar" }),
    useTextDir: () => "rtl",
}));

import { OrderWindowFeeChoice } from "./order-window-fee-choice";

const order = {
    id: "o1", status: "confirmed", city: "بغداد", price: 25_000, discount_amount: 0, delivery_fee: 5_000, payment_status: "cod",
    items: [{ product_id: "p1", name: "عطر", price: 25_000, quantity: 1 }],
} as unknown as Order;

const setDeliveryFee = vi.fn();
const show = (form: Partial<Order>, over: Partial<Order> = {}) =>
    render(<OrderWindowFeeChoice m={{ order: { ...order, ...over }, formData: form, setDeliveryFee } as unknown as OrderDetailsView} />);
const strip = () => document.querySelector("[data-fee-choice]");
const pressed = () => screen.getAllByRole("button").find((b) => b.getAttribute("aria-pressed") === "true")?.textContent;

beforeEach(() => {
    setDeliveryFee.mockClear();
    shop.shipping = { default_rate: { fee_iqd: 8_000 }, rates: { BG: { fee_iqd: 5_000 }, KE: { fee_iqd: 5_000 } } };
});
afterEach(cleanup);

describe("the delivery fee when the governorate changes", () => {
    it("shows the fee on the order and the shop's for the new one, and keeps the first until one is picked", () => {
        show({ city: "البصرة" });
        expect(strip()?.textContent).toMatch(/البصرة.*8,000.*5,000/);
        expect(pressed()).toMatch(/keep.*5,000/);
        expect(setDeliveryFee).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole("button", { name: /use.*8,000/ }));
        expect(setDeliveryFee).toHaveBeenCalledWith(8_000);
    });

    it("stays with the new fee marked once it was picked, so it can be taken back", () => {
        show({ city: "البصرة", delivery_fee: 8_000 });
        expect(pressed()).toMatch(/use.*8,000/);
        fireEvent.click(screen.getByRole("button", { name: /keep.*5,000/ }));
        expect(setDeliveryFee).toHaveBeenCalledWith(5_000);
    });

    it("asks nothing when the governorate or its price is the same", () => {
        show({ city: "بغداد" });
        show({ city: "كربلاء" });
        show({});
        expect(strip()).toBeNull();
        // The merchant gave this order free delivery; the move costs the shop the same.
        show({ city: "كربلاء" }, { delivery_fee: 0 });
        expect(strip()).toBeNull();
    });

    it("asks nothing where the amount is settled: on the road, paid up front, a refund, a gift the sender pays, no prices set", () => {
        show({ city: "البصرة" }, { status: "in_transit" });
        show({ city: "البصرة" }, { payment_status: "prepaid" });
        show({ city: "البصرة" }, { is_return: true });
        show({ city: "البصرة" }, { is_gift: true, payer: "sender" } as Partial<Order>);
        shop.shipping = null;
        show({ city: "البصرة" });
        expect(strip()).toBeNull();
    });
});
