import { describe, expect, it } from "vitest";
import { commissionRuleLines } from "./commission-rule";

/* The three rules the table was filled with (migration 20260410200000). */
describe("commissionRuleLines", () => {
  it("says what each kind of rule pays", () => {
    expect(commissionRuleLines({ type: "per_order", config: { rate_per_order: 250, currency: "IQD" } })).toEqual(["250 IQD an order"]);
    expect(commissionRuleLines({ type: "percentage", config: { percentage: 2.5, of: "order_revenue" } })).toEqual(["2.5% of the orders' money"]);
    expect(
      commissionRuleLines({ type: "tiered_bonus", config: { tiers: [{ min_orders: 0, max_orders: 100, rate: 200 }, { min_orders: 101, rate: 1300 }] } }),
    ).toEqual(["0 to 100 orders: 200 IQD an order", "From 101 orders: 1,300 IQD an order"]);
  });

  it("says nothing it cannot read", () => {
    expect(commissionRuleLines({ type: "per_order", config: {} })).toBeNull();
    expect(commissionRuleLines({ type: "tiered_bonus", config: { tiers: [] } })).toBeNull();
    expect(commissionRuleLines({ type: "custom", config: { anything: 1 } })).toBeNull();
  });
});
