import { describe, expect, it } from "vitest";
import { filterOrders } from "./filter-orders";
import type { Order, OrderItem } from "@/types/order";

const row = (id: string, items: OrderItem[]): Order =>
    ({ id, order_id: id, status: "new", is_return: false, is_replacement: false, items }) as Order;

const plain: OrderItem = { name: "Fusion", quantity: 1, price: 30000, product_id: "fusion" };

describe("«بيها عرض»: orders that took an offer", () => {
    const rows = [
        row("plain", [plain]),
        row("form", [plain, { name: "Wayfer", quantity: 1, price: 16000, offer: { source: "bump", id: "b1", placement: "form" } }]),
        row("helper", [plain, { name: "Envoy", quantity: 1, price: 19000, offer: { source: "deal", id: "d1", placement: "confirm_helper", name: "Envoy deal" } }]),
        row("older", [plain, { name: "Envoy", quantity: 1, price: 19000, added_after_order: "post_purchase_deal" }]),
    ];

    it("keeps every kind of offer order, and only those", () => {
        expect(filterOrders(rows, { orderType: "offer" }).map((o) => o.id)).toEqual(["form", "helper", "older"]);
    });

    it("leaves the list alone when the filter is off", () => {
        expect(filterOrders(rows, { status: "all" })).toHaveLength(4);
    });
});
