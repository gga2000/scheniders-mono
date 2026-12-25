import { describe, expect, it } from "vitest";
import { classifyBulkFailure } from "@/lib/order-bulk-result";
import { orderWriteErrorMessage } from "@/lib/order-status-guard";
import { isTrialOrdersUsed } from "./trial-orders";

/** The words of enforce_order_tenant_lifecycle, as PostgREST passes them on. */
const refusal = {
    code: "P0001",
    message: "The free trial has ended and its last orders are used. Pay the plan to add orders.",
    hint: "TRIAL_ORDERS_USED",
};

describe("an ended trial with no orders left", () => {
    it("is recognised from the database error, a thrown error and plain text", () => {
        expect(isTrialOrdersUsed(refusal)).toBe(true);
        expect(isTrialOrdersUsed(new Error(refusal.message))).toBe(true);
        expect(isTrialOrdersUsed(refusal.message)).toBe(true);
        expect(isTrialOrdersUsed({ code: "P0001", message: "This store is not accepting new orders" })).toBe(false);
        expect(isTrialOrdersUsed(null)).toBe(false);
    });

    it("is worded for the merchant, on one order and on many", () => {
        expect(orderWriteErrorMessage(new Error(refusal.message), (k) => k)).toBe("orders.limit.trial_orders_used");
        expect(classifyBulkFailure(refusal)).toBe("trialUsed");
    });
});
