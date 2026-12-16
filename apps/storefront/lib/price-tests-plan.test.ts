import { beforeEach, describe, expect, it, vi } from "vitest";
import { hasFeature, type PlanFeature } from "@scheniders/shared/plan-features";

/*
 * Price tests are a Business tool (price.tests, Ali's plan map 2026-12-10).
 * On a lower plan the store sells at the catalogue price and the test waits;
 * the checkout reads the same answer, so a visitor sees and pays one price.
 * The database decides (tenant_has_feature): here it answers with the plans
 * the tools started on.
 */

const state = vi.hoisted(() => ({
  shop: { plan: "professional", status: "active", is_demo: false } as { plan: string; status: string; is_demo: boolean } | null,
}));

const ARMS = [
  { id: "a", price: 34750 },
  { id: "b", price: 29750 },
];

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("./supabase/server", () => ({
  createSupabaseServiceClient: () => ({
    // public.tenant_has_feature, as the database answers with the starting plans.
    rpc: async (fn: string, args: { p_key: PlanFeature }) => {
      if (fn !== "tenant_has_feature") throw new Error(`unexpected rpc ${fn}`);
      return { data: state.shop ? hasFeature(state.shop, args.p_key) : false, error: null };
    },
    from: (table: string) => {
      const q: Record<string, unknown> = {};
      for (const name of ["select", "eq"]) q[name] = () => q;
      q.maybeSingle = async () => ({ data: state.shop, error: null });
      q.then = (resolve: (value: unknown) => unknown) =>
        Promise.resolve(
          table === "price_tests"
            ? { data: [{ id: "t1", product_id: "p1", arms: ARMS }], error: null }
            : { data: null, error: null },
        ).then(resolve);
      return q;
    },
  }),
}));

const { runningPriceTestsFresh } = await import("./price-tests");

beforeEach(() => {
  state.shop = { plan: "professional", status: "active", is_demo: false };
});

describe("price tests and the shop's plan", () => {
  it("runs the test on Business", async () => {
    const tests = await runningPriceTestsFresh("shop-1");
    expect(tests.map((t) => t.id)).toEqual(["t1"]);
  });

  it("waits during the trial (full Team) and runs for the house store", async () => {
    // A trial is full Team, which has no price tests; the house store has every tool.
    state.shop = { plan: "growth", status: "trial", is_demo: false };
    expect(await runningPriceTestsFresh("shop-1")).toEqual([]);
    state.shop = { plan: "internal", status: "active", is_demo: false };
    expect((await runningPriceTestsFresh("shop-1")).length).toBe(1);
  });

  it("sells at the catalogue price on Team or Start", async () => {
    for (const plan of ["growth", "starter"]) {
      state.shop = { plan, status: "active", is_demo: false };
      expect(await runningPriceTestsFresh("shop-1")).toEqual([]);
    }
  });
});
