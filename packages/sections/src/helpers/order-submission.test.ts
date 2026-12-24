import { describe, expect, it } from "vitest";
import { orderKeyFor, readOrderRefusal, refusalMessage } from "./order-submission";

describe("orderKeyFor", () => {
  it("keeps the key for the same order and mints one for a changed order", () => {
    const first = orderKeyFor(null, "a");
    expect(first.key.length).toBeGreaterThanOrEqual(8);
    expect(orderKeyFor(first, "a")).toBe(first);
    const changed = orderKeyFor(first, "b");
    expect(changed.key).not.toBe(first.key);
    expect(changed.eventId).not.toBe(first.eventId);
  });
});

describe("refusalMessage", () => {
  const paused = readOrderRefusal({ success: false, paused: true, error: "المتجر مسكّر للجرد", storeWhatsapp: "07800000001" });

  it("tells an English shopper the shop is paused and how to reach it", () => {
    expect(refusalMessage(paused, "en")).toContain("isn't taking new orders");
    expect(refusalMessage(paused, "en")).toContain("07800000001");
    expect(refusalMessage(readOrderRefusal({ paused: true, error: "x" }), "en")).toContain("Try again later");
  });

  it("keeps the shop's own reason for an Arabic shopper", () => {
    expect(refusalMessage(paused, "ar")).toBe("المتجر مسكّر للجرد");
  });

  it("names the field in the page's language", () => {
    expect(refusalMessage(readOrderRefusal({ field: "notes", error: "الملاحظات طويلة" }), "en")).toContain("500");
    expect(refusalMessage(readOrderRefusal({ field: "customer_name" }), "ar")).toBe("اكتب اسمك.");
  });

  it("has nothing to show an English shopper for an Arabic-only answer", () => {
    expect(refusalMessage(readOrderRefusal({ error: "خطأ" }), "en")).toBeNull();
    expect(refusalMessage(readOrderRefusal(null), "ar")).toBeNull();
  });

  it("drops what it cannot read", () => {
    expect(readOrderRefusal({ issues: [{ reason: "price_changed" }, 4], totalChanged: { total: "x" } })).toEqual({ issues: [], pointsRefused: false, paused: false });
  });
});
