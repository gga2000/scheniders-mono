import { describe, expect, it } from "vitest";
import { isAfterSaleOrder, isAfterSaleView } from "./after-sale-count";

describe("isAfterSaleOrder", () => {
    it("is a return or a replacement, flagged or RPL- numbered", () => {
        expect(isAfterSaleOrder({ is_return: true, is_replacement: false, order_id: "RTN-1-1" })).toBe(true);
        expect(isAfterSaleOrder({ is_return: false, is_replacement: true, order_id: "4261210014" })).toBe(true);
        expect(isAfterSaleOrder({ is_return: false, is_replacement: false, order_id: "RPL-2926-1" })).toBe(true);
        expect(isAfterSaleOrder({ is_return: false, is_replacement: false, order_id: "4261210014" })).toBe(false);
        expect(isAfterSaleOrder({ is_return: null, is_replacement: null, order_id: null })).toBe(false);
    });
});

describe("isAfterSaleView", () => {
    it("is true only where the list is narrowed to returns or replacements", () => {
        expect(isAfterSaleView({ status: "confirmed" })).toBe(false);
        expect(isAfterSaleView({ status: "all", orderType: "offer" })).toBe(false);
        expect(isAfterSaleView({ status: "confirmed", orderType: "refund" })).toBe(true);
        expect(isAfterSaleView({ status: "all", orderType: "replacement" })).toBe(true);
        expect(isAfterSaleView({ status: "refunds" })).toBe(true);
        expect(isAfterSaleView({ status: "replacements" })).toBe(true);
        expect(isAfterSaleView({ status: "all", isReturn: true })).toBe(true);
    });
});
