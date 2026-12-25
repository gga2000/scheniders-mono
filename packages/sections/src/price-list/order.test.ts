import { describe, expect, it } from "vitest";
import type { PriceListEntry } from "@scheniders/shared";
import { pickKey, piecesOf, typedPieces, wholesaleMessage, wholesaleOrder, wholesaleStep, type PriceListOrderable } from "./order";
import { piecesText, priceListDay } from "./strings";

const entry = (id: string, name: string, price: number, minPieces: number): PriceListEntry => ({
  id, name, price, minPieces, detail: "", from: false, was: null, image: null, category: null, soldOut: false, sell_unit: null, unit_step: null,
});
const plain: PriceListOrderable = { href: "/products/x", price: 29750, left: 5, variants: [], box: false };
const entries = [entry("a", "إنفوي", 21500, 6), entry("b", "تيشيرت", 13000, 12)];
const products = {
  a: plain,
  b: { ...plain, variants: [{ id: "s", name: "S", price: 18000, left: 4 }, { id: "m", name: "M", price: 18000, left: 9 }] },
};

describe("wholesale counts", () => {
  it("goes straight to the least pieces, and back to none under them", () => {
    expect(wholesaleStep(0, 1, 6, false)).toBe(6);
    expect(wholesaleStep(6, 1, 6, false)).toBe(7);
    expect(wholesaleStep(6, -1, 6, false)).toBe(0);
    expect(typedPieces(4, 6, false)).toBe(6);
    expect(typedPieces(0, 6, false)).toBe(0);
  });

  it("mixes sizes freely and counts them together", () => {
    expect(wholesaleStep(0, 1, 12, true)).toBe(1);
    expect(typedPieces(4, 12, true)).toBe(4);
    const picks = { [pickKey("b", "s")]: 5, [pickKey("b", "m")]: 4 };
    expect(piecesOf(picks, "b")).toBe(9);
    expect(wholesaleOrder(entries, products, picks).short).toEqual({ name: "تيشيرت", count: 3 });
    expect(wholesaleOrder(entries, products, { ...picks, [pickKey("b", "m")]: 7 }).short).toBeNull();
  });
});

describe("the wholesale message", () => {
  it("carries every line with its price, and the sum", () => {
    const order = wholesaleOrder(entries, products, { [pickKey("a", null)]: 6, [pickKey("b", "m")]: 12 });
    expect(order.total).toBe(6 * 21500 + 12 * 13000);
    expect(wholesaleMessage(order, "ar")).toBe(
      ["هلا، أريد أطلب من قائمة الجملة:", "• إنفوي ×6: 129,000 د.ع", "• تيشيرت (M) ×12: 156,000 د.ع", "المجموع بدون التوصيل: 285,000 د.ع"].join("\n"),
    );
  });

  it("says a weight as a weight", () => {
    const nuts: PriceListEntry = { ...entry("n", "جوز", 4000, 4), sell_unit: "kg", unit_step: 0.25 };
    const order = wholesaleOrder([nuts], { n: plain }, { [pickKey("n", null)]: 10 });
    expect(wholesaleMessage(order, "ar")).toContain("• جوز 2.5 كغم: 40,000 د.ع");
    expect(wholesaleMessage(order, "en")).toContain("• جوز 2.5 kg: 40,000 IQD");
  });
});

describe("words", () => {
  it("counts pieces as Arabic does", () => {
    expect([1, 2, 3, 10, 11].map((n) => piecesText(n, "ar"))).toEqual(["قطعة وحدة", "قطعتين", "3 قطع", "10 قطع", "11 قطعة"]);
  });

  it("dates a list by the day in Baghdad", () => {
    const late = new Date("2026-12-24T21:30:00Z");
    expect(priceListDay(late, "en")).toBe("25 December");
    expect(priceListDay(late, "ar")).toBe("25 كانون الأول");
  });
});
