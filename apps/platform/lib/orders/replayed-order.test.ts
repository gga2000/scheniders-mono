import { describe, expect, it } from "vitest";
import type { CreateOrderInput, Order } from "@/types/order";
import { isReplayedOrder, savedOrderMatches } from "./replayed-order";

const sent = {
    customer_name: "Ali ", phone: "07701234567", city: "بغداد", address_details: "Karrada", notes: "",
    price: 10000, delivery_fee: 5000,
    items: [{ product_id: "p1", variant_id: "red", name: "Shirt", price: 10000, quantity: 1 }],
} as unknown as CreateOrderInput;
const saved = {
    ...sent, id: "o1", customer_name: "Ali", phone: "9647701234567", notes: null, discount_amount: 0,
    governorate_code: "BGD", is_gift: false, is_shop_order: false,
    items: [{ product_id: "p1", variant_id: "red", name: "Shirt", price: 10000, quantity: 1, unit_cost: 4000 }],
} as unknown as Order;

describe("replayed create", () => {
    it("knows a replay by the service's mark", () => {
        expect(isReplayedOrder({ ...saved, idempotent_replay: true })).toBe(true);
        expect(isReplayedOrder(saved)).toBe(false);
        expect(isReplayedOrder(null)).toBe(false);
    });

    it("matches the same form whatever the server filled in", () => {
        expect(savedOrderMatches(saved, sent)).toBe(true);
    });

    it.each([
        ["phone", { phone: "07709999999" }],
        ["address", { address_details: "Mansour" }],
        ["price", { price: 9000 }],
        ["variant", { items: [{ ...sent.items![0], variant_id: "blue" }] }],
        ["quantity", { items: [{ ...sent.items![0], quantity: 2 }] }],
    ])("does not match when the %s was changed", (_name, change) => {
        expect(savedOrderMatches(saved, { ...sent, ...change } as CreateOrderInput)).toBe(false);
    });
});
