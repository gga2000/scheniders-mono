import { describe, expect, it } from "vitest";
import type { Order } from "@/types/order";
import { mergeBlock } from "./merge-rule";

const order = (over: Partial<Order>) => ({ status: "confirmed", ...over }) as Order;

describe("mergeBlock", () => {
    it.each(["new", "contacted", "no_response", "suspended", "confirmed"] as const)("takes %s", (status) => {
        expect(mergeBlock(order({ status }), false)).toBeNull();
    });
    it.each(["in_transit", "delivered", "completed", "rejected", "cancelled", "return_pending", "refund_delivered"] as const)("refuses %s", (status) => {
        expect(mergeBlock(order({ status }), false)).toBe("status");
    });
    it("refuses refunds, replacements, trashed orders and live parcels", () => {
        expect(mergeBlock(order({ is_return: true }), false)).toBe("afterSale");
        expect(mergeBlock(order({ is_replacement: true }), false)).toBe("afterSale");
        expect(mergeBlock(order({ deleted_at: "2026-12-01T00:00:00Z" }), false)).toBe("trashed");
        expect(mergeBlock(order({}), true)).toBe("courier");
    });
});
