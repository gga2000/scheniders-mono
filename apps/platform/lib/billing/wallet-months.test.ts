import { expect, it } from "vitest";
import type { InvoiceTransaction } from "./monthly-invoice";
import { monthNumber, summarizeWalletMonth } from "./wallet-months";

const tx = (type: string, amount_iqd: number, description: string, reference_id: string | null, hour: number): InvoiceTransaction => ({
    type, amount_iqd, description, reference_id, balance_after_iqd: 0, payment_method: null, created_at: `2026-12-01T${String(hour).padStart(2, "0")}:00:00Z`,
});

it("names a month by its number", () => {
    expect(monthNumber("2026-12")).toBe("12/2026");
});

it("a taken-back top-up is not money in; an undone delivery is neither a fee nor an order; the line adds up", () => {
    const month = summarizeWalletMonth("2026-12", [
        tx("topup", 50_000, "Top-up", "topup_request:1", 1),
        tx("adjustment", -20_000, "Taken back: wrong shop", "take_back:1", 2),
        tx("charge", -55, "Delivered order A1", "delivered:1", 3),
        tx("charge", -55, "Delivered order A2", "delivered:2", 4),
        tx("refund", 55, "Delivered order A2 undone", "delivered:2", 5),
        tx("charge", -9000, "Monthly subscription (starter)", "subscription:1", 6),
        tx("gift", 0, "Gift: 7 days", "gift:1", 7),
    ], 1000);
    expect(month).toEqual({ moneyIn: 30_000, fees: 9055, orders: 1, left: 21_945 });
    expect(1000 + month.moneyIn - month.fees).toBe(month.left);
});

it("an order undone the month after it was charged gives its fee back, and is not minus one order", () => {
    const month = summarizeWalletMonth("2026-12", [tx("refund", 55, "Delivered order A1 undone", "delivered:1", 1)], 1000);
    expect(month).toEqual({ moneyIn: 0, fees: -55, orders: 0, left: 1055 });
});
