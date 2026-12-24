import { describe, expect, it } from "vitest";
import { matchParsedRows } from "./match-engine";
import type { ParsedPDFRow } from "@/types/delivery-import";
import type { Order } from "@/types/order";

const pdfRow: ParsedPDFRow = {
    rowNumber: 1, storeName: "Scheniders", shipmentNumber: "12603020", address: "Basra", phone: "07701234567",
    shipmentAmount: 50000, deliveryFee: 5000, netToMerchant: 45000, status: "تم التسليم", itemCount: 1,
    entryDate: "2026-11-03", notes: "", isNegative: false, isPriceChanged: false, isPartialDelivery: false, isReorder: false,
};

const order = (status: Order["status"]) =>
    ({ id: "o1", order_id: "12603020", phone: "07701234567", price: 50000, status, is_return: false, created_at: "2026-11-01T10:00:00Z" }) as Order;

describe("matchParsedRows with the Prime link", () => {
    it("an order the link already delivered is a clean match on the statement", () => {
        const [match] = matchParsedRows([pdfRow], [order("delivered")], new Set(["o1"]));
        expect(match.category).toBe("clean");
    });

    it("an order delivered some other way is still flagged as already delivered", () => {
        const [match] = matchParsedRows([pdfRow], [order("delivered")]);
        expect(match.category).toBe("already_delivered");
    });

    it("a completed order stays flagged even if the link delivered it", () => {
        const [match] = matchParsedRows([pdfRow], [order("completed")], new Set(["o1"]));
        expect(match.category).toBe("already_delivered");
    });
});

describe("the statement's amount against the cash at the door (audit OR-5)", () => {
    const withFee = (over: Partial<Order> = {}) => ({ ...order("in_transit"), price: 35_000, delivery_fee: 5_000, payment_status: "cod", ...over }) as Order;
    const match = (shipmentAmount: number, over: Partial<Order> = {}) => matchParsedRows([{ ...pdfRow, shipmentAmount }], [withFee(over)])[0];

    it("price plus delivery is a clean match; the price alone is short", () => {
        expect(match(40_000)).toMatchObject({ category: "clean", amountDifference: 0 });
        expect(match(35_000)).toMatchObject({ category: "amount_mismatch", amountDifference: -5_000 });
    });

    it.each([
        ["an order already paid", { payment_status: "prepaid" }],
        ["a gift its sender pays for", { is_gift: true, payer: "sender" }],
    ] as const)("cash collected on %s is flagged", (_, over) => {
        expect(match(40_000, over)).toMatchObject({ category: "amount_mismatch", amountDifference: 40_000 });
        expect(match(0, over).category).toBe("clean");
    });

    it("the 1 IQD placeholder of a swap that pays the customer is clean", () => {
        expect(match(1, { is_replacement: true, price: -10_000 }).category).toBe("clean");
    });
});
