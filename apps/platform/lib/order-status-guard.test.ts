import { describe, expect, it } from "vitest";
import { ExchangedOrderStatusError, isExchangedOriginalStatusViolation, orderWriteErrorMessage, readRefusal } from "./order-status-guard";
import { classifyBulkFailure } from "./order-bulk-result";

describe("what staff read when the database refuses", () => {
    it.each([
        ["the returned piece of order 5 is already taken in: undo that first", "orders.status.pieceTakenIn"],
        ["The returned part was already taken in at the returns desk: undo that first", "orders.status.pieceTakenIn"],
        ["a piece of order 5 was refunded or swapped: its line stays as it was sold", "orders.edit.lineRefunded"],
        ["order 5 already gave 25000 IQD back: its price cannot go below that", "orders.edit.belowRefunded"],
        ["order 5 is a real order, not an unfinished checkout", "orders.status.notACart"],
        ["the pieces of order 5 are on another order now", "orders.status.piecesMoved"],
        ["the whole order of this piece already came back to the shelf", "orders.status.saleCameBack"],
        ["this refund or replacement was called off, so its piece is not expected", "orders.status.calledOff"],
    ])("%s", (message, key) => {
        expect(orderWriteErrorMessage({ code: "23514", message }, (k) => k)).toBe(key);
    });
});

describe("a write the database answered with no row", () => {
    const conflict = new Error("CONFLICT_DETECTED");
    const said = (error: unknown) => orderWriteErrorMessage(error, (k) => k);

    it("is a missing right for someone who may only look", () => {
        const refused = readRefusal(conflict, () => false);
        expect(said(refused)).toBe("errorText.notAllowed");
        expect(classifyBulkFailure(refused)).toBe("permission");
    });

    it("is a colleague's change for everyone else", () => {
        const refused = readRefusal(conflict, () => true);
        expect(said(refused)).toBe("orders.error.conflict");
        expect(classifyBulkFailure(refused)).toBe("conflict");
    });

    it("leaves every other failure as it is", () => {
        const offline = new TypeError("Failed to fetch");
        expect(readRefusal(offline, () => false)).toBe(offline);
    });
});

describe("isExchangedOriginalStatusViolation", () => {
    it("recognises the exchange guard's refusal", () => {
        expect(isExchangedOriginalStatusViolation({
            code: "23514",
            message: "This order was delivered and has an exchange or return. Keep it delivered and record the outcome on the exchange or return order.",
        })).toBe(true);
    });

    it("ignores other check violations and other errors", () => {
        expect(isExchangedOriginalStatusViolation({ code: "23514", message: "created_at cannot be in the future" })).toBe(false);
        expect(isExchangedOriginalStatusViolation({ code: "42501", message: "has an exchange or return" })).toBe(false);
        expect(isExchangedOriginalStatusViolation(new Error("boom"))).toBe(false);
        expect(isExchangedOriginalStatusViolation(null)).toBe(false);
    });
});

describe("orderWriteErrorMessage", () => {
    const t = (key: string) => `[${key}]`;

    it("says the same thing for the typed error and the raw database error", () => {
        const raw = { code: "23514", message: "This order was delivered and has an exchange or return." };
        expect(orderWriteErrorMessage(new ExchangedOrderStatusError(), t)).toBe("[orders.status.exchangedOriginal]");
        expect(orderWriteErrorMessage(raw, t)).toBe("[orders.status.exchangedOriginal]");
    });

    it("translates a version conflict instead of showing its code", () => {
        expect(orderWriteErrorMessage(new Error("CONFLICT_DETECTED"), t)).toBe("[orders.error.conflict]");
    });

    it("keeps other messages and falls back for an empty one", () => {
        expect(orderWriteErrorMessage(new Error("Order not found"), t)).toBe("Order not found");
        expect(orderWriteErrorMessage({}, t)).toBe("[orders.error.updateFailed]");
    });
});
