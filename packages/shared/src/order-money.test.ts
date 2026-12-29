import { describe, expect, it } from "vitest";
import { computeCodAmount, courierAmount, doorCash, doorCashAmounts, isPrepaid } from "./order-money";

// The merchant app's own tests (apps/platform/lib/order-money.test.ts) hold
// every edge of these amounts. These pin the rule where it now lives, for the
// store's order page that reads it too.

describe("doorCashAmounts", () => {
  it("collects the items after the discount plus delivery, and never takes the discount off twice", () => {
    expect(doorCashAmounts({ price: 20000, delivery_fee: 5000, discount_amount: 3000, payment_status: "pending" })).toEqual({ collect: 25000, pay: 0 });
  });

  it("collects nothing once the order is paid, or when a gift's sender pays by transfer", () => {
    for (const payment_status of ["prepaid", "paid"]) {
      expect(isPrepaid(payment_status)).toBe(true);
      expect(doorCashAmounts({ price: 20000, delivery_fee: 5000, payment_status })).toEqual({ collect: 0, pay: 0 });
    }
    expect(computeCodAmount({ price: 20000, delivery_fee: 5000, payment_status: "pending", is_gift: true, payer: "sender" })).toBe(0);
    expect(computeCodAmount({ price: 20000, delivery_fee: 5000, payment_status: "pending", is_gift: true, payer: "recipient" })).toBe(25000);
  });

  it("pays the customer on a swap for a cheaper piece and on a refund, and asks them for nothing", () => {
    expect(courierAmount({ price: -10000, delivery_fee: 5000 })).toBe(-5000);
    expect(doorCashAmounts({ price: -10000, delivery_fee: 5000, is_replacement: true })).toEqual({ collect: 0, pay: 5000 });
    expect(doorCashAmounts({ price: -30000, delivery_fee: 5000, is_return: true })).toEqual({ collect: 0, pay: 25000 });
  });
});

describe("doorCash", () => {
  it("names the way the cash goes, by the same rule", () => {
    expect(doorCash({ price: 20000, delivery_fee: 5000, payment_status: "pending" })).toBe("collect");
    expect(doorCash({ price: 20000, delivery_fee: 5000, payment_status: "prepaid" })).toBe("none");
    expect(doorCash({ price: 20000, is_gift: true, payer: "sender" })).toBe("none");
    expect(doorCash({ price: -30000, delivery_fee: 5000, is_return: true })).toBe("pay");
    // The fee the store keeps is all the piece was worth.
    expect(doorCash({ price: -5000, delivery_fee: 5000, is_return: true })).toBe("none");
  });
});
