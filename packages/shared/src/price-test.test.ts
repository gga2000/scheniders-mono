import { describe, expect, it } from "vitest";
import { analyzePriceTest, priceTestArmFor, type PriceTestReport } from "./price-test";

const test = {
  id: "11111111-1111-1111-1111-111111111111",
  product_id: "p",
  arms: [
    { id: "a", price: 34750 },
    { id: "b", price: 29750 },
  ],
};

function report(
  arms: Array<{ id: string; price: number; visitors: number }>,
  orders: PriceTestReport["orders"],
  startedDaysAgo = 7,
): PriceTestReport {
  const now = new Date("2026-12-15T00:00:00Z");
  return {
    test: {
      id: test.id,
      name: "t",
      product_id: "p",
      status: "running",
      started_at: new Date(now.getTime() - startedDaysAgo * 86_400_000).toISOString(),
      stopped_at: null,
      courier_fee_iqd: 5000,
    },
    odds: { ship: 0.75, deliver: 0.95 },
    arms,
    orders,
  };
}

function orders(armId: string, n: number, profit: number, outcome: PriceTestReport["orders"][number]["outcome"] = "delivered") {
  return Array.from({ length: n }, () => ({
    arm_id: armId,
    outcome,
    profit_if_delivered: profit,
    loss_if_refused: 5000,
    created_at: "2026-12-10T00:00:00Z",
  }));
}

const NOW = new Date("2026-12-15T00:00:00Z");

describe("priceTestArmFor", () => {
  it("keeps a visitor on one arm and splits visitors about equally", () => {
    expect(priceTestArmFor(test, "v-1")).toEqual(priceTestArmFor(test, "v-1"));
    const counts = { a: 0, b: 0 };
    for (let i = 0; i < 10000; i++) counts[priceTestArmFor(test, crypto.randomUUID()).id as "a" | "b"]++;
    expect(counts.a / 10000).toBeGreaterThan(0.47);
    expect(counts.a / 10000).toBeLessThan(0.53);
  });
});

describe("analyzePriceTest", () => {
  it("calls the higher price the winner when it earns clearly more per visitor", () => {
    const r = report(
      [
        { id: "a", price: 34750, visitors: 3000 },
        { id: "b", price: 29750, visitors: 3000 },
      ],
      [...orders("a", 120, 17298), ...orders("b", 125, 12298)],
    );
    const out = analyzePriceTest(r, NOW, 5000);
    expect(out.verdict).toEqual({ kind: "winner", armId: "a" });
    const a = out.arms.find((x) => x.id === "a");
    expect(a?.profitPer100).toBe(Math.round((120 * 17298 * 100) / 3000));
    expect(out.splitProblem).toBe(false);
  });

  it("lets more orders beat a higher margin", () => {
    const r = report(
      [
        { id: "a", price: 34750, visitors: 1500 },
        { id: "b", price: 29750, visitors: 1500 },
      ],
      [...orders("a", 25, 17298), ...orders("b", 90, 12298)],
    );
    expect(analyzePriceTest(r, NOW, 5000).verdict).toEqual({ kind: "winner", armId: "b" });
  });

  it("waits for the minimum days and orders", () => {
    const r = report(
      [
        { id: "a", price: 34750, visitors: 300 },
        { id: "b", price: 29750, visitors: 300 },
      ],
      [...orders("a", 10, 17298), ...orders("b", 12, 12298)],
      1,
    );
    const v = analyzePriceTest(r, NOW, 2000).verdict;
    expect(v.kind).toBe("too_early");
  });

  it("counts open orders at the shop's odds and refused parcels as a loss", () => {
    const r = report(
      [
        { id: "a", price: 34750, visitors: 100 },
        { id: "b", price: 29750, visitors: 100 },
      ],
      [...orders("a", 1, 10000, "open"), ...orders("b", 1, 10000, "refused")],
    );
    const out = analyzePriceTest(r, NOW, 1000);
    // open: 0.75 * 0.95 * 10000 - 0.75 * 0.05 * 5000 = 6937.5 per 100 visitors
    expect(out.arms.find((x) => x.id === "a")?.profitPer100).toBeCloseTo(6937.5, -1);
    expect(out.arms.find((x) => x.id === "b")?.profitPer100).toBe(-5000);
  });

  it("splits the chance evenly while no arm has an order", () => {
    const r = report(
      [
        { id: "a", price: 34750, visitors: 50 },
        { id: "b", price: 29750, visitors: 50 },
      ],
      [],
      0,
    );
    const out = analyzePriceTest(r, NOW, 1000);
    expect(out.arms.map((a) => a.chanceBest)).toEqual([0.5, 0.5]);
  });

  it("flags a broken visitor split", () => {
    const r = report(
      [
        { id: "a", price: 34750, visitors: 1200 },
        { id: "b", price: 29750, visitors: 800 },
      ],
      [],
    );
    expect(analyzePriceTest(r, NOW, 500).splitProblem).toBe(true);
  });
});
