import { describe, expect, it } from "vitest";
import { findingSettings, parseSeen, takePhonesOut, withSeen } from "./finding";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("findingSettings", () => {
  it("shows the parts that need nobody, and waits for a yes on questions", () => {
    expect(findingSettings(undefined)).toEqual({
      adsShelf: true, pinnedAdProducts: [], seenLately: true, moreProducts: true, wishes: true, questions: false, groupBasket: true, reorder: true,
    });
  });
  it("shows no other products in a one-product store, or once switched off", () => {
    expect(findingSettings({ single_product_id: id(1) }).moreProducts).toBe(false);
    expect(findingSettings({ finding: { more_products: false } }).moreProducts).toBe(false);
  });
  it("follows the merchant's switches and keeps at most eight pinned products, once each", () => {
    const pinned = [id(1), id(1), ...Array.from({ length: 12 }, (_, i) => id(i + 2))];
    const s = findingSettings({ finding: { ads_shelf: false, seen_lately: false, wishes: false, questions: true, group_basket: false, reorder: false, ads_products: pinned } });
    expect(s).toMatchObject({ adsShelf: false, seenLately: false, wishes: false, questions: true, groupBasket: false, reorder: false });
    expect(s.pinnedAdProducts).toEqual(Array.from({ length: 8 }, (_, i) => id(i + 1)));
  });
});

describe("the seen cookie", () => {
  it("puts the newest first, once, and keeps seven", () => {
    let raw = "";
    for (let n = 1; n <= 9; n++) raw = withSeen(raw, id(n));
    raw = withSeen(raw, id(5));
    expect(parseSeen(raw)).toEqual([5, 9, 8, 7, 6, 4, 3].map(id));
  });
  it("drops anything that is not a product id", () => {
    expect(parseSeen(`<script>.${id(1)}.'; drop table`)).toEqual([id(1)]);
    expect(withSeen(id(1), "sample-product")).toBe(id(1));
  });
});

describe("takePhonesOut", () => {
  it.each([
    ["يثبت هواية؟ رقمي 0770 123 4567", "يثبت هواية؟ رقمي", "07701234567"],
    ["رقمي ٠٧٧٠١٢٣٤٥٦٧ خابرني", "رقمي خابرني", "07701234567"],
    ["call +964 770-123-4567", "call", "07701234567"],
    ["كارتي 4111111111111111", "كارتي", null],
  ])("%s", (typed, text, phone) => {
    expect(takePhonesOut(typed)).toEqual({ text, phone });
  });
  it("leaves sizes and prices alone", () => {
    const text = "أكو 100 مل بـ 25,000؟";
    expect(takePhonesOut(text)).toEqual({ text, phone: null });
  });
});
