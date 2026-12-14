import { describe, expect, it } from "vitest";
import { myCallsDueShopIds } from "./my-calls-due";

const ME = "11111111-1111-4111-8111-111111111111";
const NOOR = "22222222-2222-4222-8222-222222222222";

describe("myCallsDueShopIds", () => {
  it("keeps only my shops, each once, in the order the calls fell due", () => {
    const tasks = [
      { tenant_id: "shop-late", owner_id: ME },
      { tenant_id: "shop-noor", owner_id: NOOR },
      { tenant_id: "shop-today", owner_id: ME },
      // A second task on the same shop is one shop to call.
      { tenant_id: "shop-late", owner_id: ME },
      // A shop nobody owns yet is nobody's call.
      { tenant_id: "shop-unowned", owner_id: null },
    ];
    expect(myCallsDueShopIds(tasks, ME)).toEqual(["shop-late", "shop-today"]);
  });

  it("is empty when none of my shops has a call due", () => {
    expect(myCallsDueShopIds([{ tenant_id: "shop-noor", owner_id: NOOR }], ME)).toEqual([]);
  });
});
