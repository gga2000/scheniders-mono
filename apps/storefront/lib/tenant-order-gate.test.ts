import { describe, expect, it } from "vitest";
import { billingPausedMessage, tenantOrderBlock } from "./tenant-order-gate";

const live = { status: "trial", is_prospect: false, restrictions: null };

describe("tenantOrderBlock", () => {
  it("lets an active or trial store take orders", () => {
    expect(tenantOrderBlock(live)).toBeNull();
    expect(tenantOrderBlock({ ...live, status: "active" })).toBeNull();
  });

  it("refuses a demo store built for a sales lead", () => {
    expect(tenantOrderBlock({ ...live, is_prospect: true })).toBe("هذا متجر تجريبي وما يستقبل طلبات.");
  });

  it("refuses an inactive store and a paused one", () => {
    expect(tenantOrderBlock({ ...live, status: "suspended" })).toBe("المتجر مو شغّال هسه.");
    const paused = { ...live, status: "limited", restrictions: { blocks: { new_orders: true } } };
    expect(tenantOrderBlock(paused)).toBe("المتجر موقّف الطلبات هسه.");
    const ended = { ...paused, restrictions: { ...paused.restrictions, paused_until: "2020-01-01T00:00:00Z" } };
    expect(tenantOrderBlock(ended)).toBeNull();
  });
});

describe("billingPausedMessage", () => {
  it("gives the shopper the store's WhatsApp so the sale is not lost", () => {
    expect(billingPausedMessage(" 07701112222 ")).toContain("واتساب 07701112222");
  });

  it("still reads kindly when the store has no WhatsApp number", () => {
    expect(billingPausedMessage(null)).toBe("المتجر ما يستقبل طلبات جديدة هسه. جرّب مرة ثانية بعدين.");
    expect(billingPausedMessage("  ")).not.toContain("واتساب");
  });
});
