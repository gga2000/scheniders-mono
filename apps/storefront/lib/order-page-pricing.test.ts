import { describe, expect, it } from "vitest";
import type { GovernorateShippingConfig } from "@scheniders/shared";
import { repriceOrder, type OrderMoney } from "./order-page-pricing";


const shipping: GovernorateShippingConfig = {
  default_rate: { fee_iqd: 5000, free_threshold_iqd: 75000 },
  rates: { BA: { fee_iqd: 8000 } },
};

const order = (over: Partial<OrderMoney> = {}): OrderMoney => ({
  lines: [{ price: 25000, quantity: 1 }],
  price: 23000, // 2,000 off at checkout
  deliveryFee: 5000,
  governorate: "BGD",
  ...over,
});

describe("repriceOrder", () => {
  it("keeps the discount as the amount it was when a piece is added", () => {
    const next = repriceOrder(order(), { lines: [{ price: 25000, quantity: 1 }, { price: 10000, quantity: 2 }] }, null);
    expect(next.price).toBe(43000);
  });

  it("never goes below zero", () => {
    expect(repriceOrder(order({ price: 1000 }), { lines: [{ price: 5000, quantity: 1 }] }, null).price).toBe(0);
  });

  it("moves the shop's own rate with the governorate, and drops it at the free delivery amount", () => {
    expect(repriceOrder(order(), { governorate: "BA" }, shipping).deliveryFee).toBe(8000);
    expect(repriceOrder(order(), { lines: [{ price: 25000, quantity: 3 }] }, shipping).deliveryFee).toBe(0);
  });

  it("leaves a fee the shop set by hand alone", () => {
    expect(repriceOrder(order({ deliveryFee: 3000 }), { governorate: "BA" }, shipping)).toEqual({ price: 23000, deliveryFee: 3000 });
  });
});
