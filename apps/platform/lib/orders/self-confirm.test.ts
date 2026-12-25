import { describe, expect, it } from "vitest";
import { buildRiskData } from "@/lib/customer-trust-risk";
import type { Order } from "@/types/order";
import { orderSelfConfirm } from "./self-confirm";

const risk = (over: { level?: "low" | "medium" | "high"; delivered?: number; blacklisted?: boolean } = {}): Order["risk_data"] => {
    const base = buildRiskData(undefined);
    return {
        ...base,
        level: over.level ?? "low",
        isBlacklisted: over.blacklisted ?? false,
        historicalData: { ...base.historicalData, deliveredCount: over.delivered ?? 1 },
    };
};
const order = (over: Partial<Pick<Order, "self_confirmed_at" | "needs_attention" | "risk_data">> = {}) => ({
    self_confirmed_at: "2026-12-24T09:00:00Z",
    needs_attention: false,
    risk_data: risk(),
    ...over,
});

describe("orderSelfConfirm", () => {
    it("shows nothing until the shopper confirmed", () => {
        expect(orderSelfConfirm(order({ self_confirmed_at: null }))).toBeNull();
    });

    it("trusts a number that received an order here before", () => {
        expect(orderSelfConfirm(order())).toBe("known");
    });

    it("still asks for the call on a new, risky, blocked, flagged or unread number", () => {
        for (const over of [
            { risk_data: risk({ delivered: 0 }) },
            { risk_data: risk({ level: "medium" }) },
            { risk_data: risk({ blacklisted: true }) },
            { needs_attention: true },
            { risk_data: undefined },
        ]) {
            expect(orderSelfConfirm(order(over))).toBe("call");
        }
    });
});
