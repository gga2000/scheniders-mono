import { describe, expect, it } from "vitest";
import { doorInsight, goalMath, groupShops, type DoorRow, type GrowShop } from "./grow";

const en = (e: string) => e;
const NOW = Date.parse("2026-12-16T09:00:00Z");

describe("goalMath", () => {
  it("counts the days and the shops a week still needed", () => {
    const m = goalMath({ target: 50, by: "2027-02-01", hidden: false }, 12, 7, NOW);
    expect(m.daysLeft).toBe(47);
    expect(m.left).toBe(38);
    expect(m.needPerWeek).toBe(6);
    expect(m.pacePerWeek).toBe(1.25);
    expect(m.state).toBe("behind");
  });

  it("says reached once the target is met, and needs nothing more", () => {
    const m = goalMath({ target: 10, by: "2027-02-01", hidden: false }, 11, 4, NOW);
    expect(m.state).toBe("reached");
    expect(m.needPerWeek).toBe(0);
    expect(m.share).toBe(1);
  });

  it("says past when the day went by unmet", () => {
    expect(goalMath({ target: 10, by: "2026-12-01", hidden: false }, 3, 1, NOW).state).toBe("past");
  });
});

const shop = (over: Partial<GrowShop>): GrowShop => ({
  tenant_id: "x", display_id: 1, name: "S", status: "active", plan: "growth", trial_ends_at: null,
  created_at: "2026-11-01T00:00:00Z", paying: false, has_owner: true, orders: 5, published: true, ...over,
});

describe("groupShops", () => {
  const shops = [
    shop({ tenant_id: "a", status: "trial", trial_ends_at: new Date(NOW + 2 * 86_400_000).toISOString(), orders: 0 }),
    shop({ tenant_id: "b", status: "trial", trial_ends_at: new Date(NOW + 6 * 86_400_000).toISOString(), published: false }),
    shop({ tenant_id: "c", paying: true }),
  ];
  it("finds trials ending in 3 days, shops with no order, and stores never published", () => {
    expect(groupShops("trial_ending", shops, NOW, new Set()).map((s) => s.tenant_id)).toEqual(["a"]);
    expect(groupShops("no_order", shops, NOW, new Set()).map((s) => s.tenant_id)).toEqual(["a"]);
    expect(groupShops("no_store", shops, NOW, new Set()).map((s) => s.tenant_id)).toEqual(["b"]);
    expect(groupShops("paying", shops, NOW, new Set()).map((s) => s.tenant_id)).toEqual(["c"]);
    expect(groupShops("picked", shops, NOW, new Set(["b"])).map((s) => s.tenant_id)).toEqual(["b"]);
  });
});

describe("doorInsight", () => {
  const row = (door: DoorRow["door"], shops: number, paid: number): DoorRow => ({ door, shops, paid, orders: 0, details: [] });
  it("trusts a door only with enough shops", () => {
    expect(doorInsight([row("ad", 9, 5), row("staff", 2, 2)], en)).toContain("Ads");
  });
  it("speaks of older shops when no door is known yet", () => {
    expect(doorInsight([row("unknown", 4, 1)], en)).toContain("before the door was kept");
  });
});
