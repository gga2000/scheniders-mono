import { describe, expect, it } from "vitest";
import { resolveProductAttributes } from "@scheniders/shared";
import { buildDealView, clockText } from "./deal-model";
import type { Offer } from "./offer";

const defs = [
  {
    id: "notes",
    key: "notes",
    kind: "group_list",
    name_i18n: { ar: "هرم الروائح" },
    group_keys: [
      { key: "top", label_i18n: { ar: "المقدمة" } },
      { key: "base", label_i18n: { ar: "القاعدة" } },
    ],
  },
  { id: "lon", key: "longevity", kind: "range", name_i18n: { ar: "الثبات" }, range_min: 1, range_max: 5 },
  { id: "sil", key: "sillage", kind: "range", name_i18n: { ar: "الفوحان" }, range_min: 1, range_max: 5 },
  { id: "lead", key: "scent_lead", kind: "text", name_i18n: { ar: "الريحة بسطر" } },
];

const attributes = resolveProductAttributes(defs, [
  { product_id: "p", attribute_def_id: "notes", value: { top: ["نعناع بارد", "شي غريب"], base: ["فانيليا مدغشقرية"] } },
  { product_id: "p", attribute_def_id: "lon", value: 4.7 },
  { product_id: "p", attribute_def_id: "sil", value: 4.5 },
  { product_id: "p", attribute_def_id: "lead", value: { ar: "منعش ببداية نعناع" } },
]);

const offer: Offer = {
  kind: "deal",
  product_id: "p",
  name: "انفوي",
  image_url: null,
  base_price: 24000,
  offer_price: 19000,
  compare_at_price: 42000,
  discount_percentage: 21,
  headline: null,
  description: null,
  expires_at: "2026-12-06T12:10:00.000Z",
  attributes,
  total_if_added: 55750,
};

describe("buildDealView", () => {
  it("draws the real price ladder, highest first, and the saving against the highest price", () => {
    const v = buildDealView(offer, "ar");
    expect(v.ladder.map((r) => [r.key, r.amount, r.pct])).toEqual([
      ["original", 42000, 100],
      ["store", 24000, 57],
      ["yours", 19000, 45],
    ]);
    expect(v.save).toBe(23000);
  });

  it("leaves out the original row when the product has no higher was-price", () => {
    const v = buildDealView({ ...offer, compare_at_price: null }, "ar");
    expect(v.ladder.map((r) => r.key)).toEqual(["store", "yours"]);
    expect(v.save).toBe(5000);
  });

  it("reads the product's own facts, lead line and note stages, with library photos", () => {
    const v = buildDealView(offer, "ar");
    expect(v.facts).toEqual([
      { key: "longevity", big: "4.7 / 5", small: "الثبات" },
      { key: "sillage", big: "4.5 / 5", small: "الفوحان" },
    ]);
    expect(v.lead).toBe("منعش ببداية نعناع");
    expect(v.stages.map((s) => s.label)).toEqual(["المقدمة", "القاعدة"]);
    expect(v.stages[0]?.notes[0]?.photo).toMatch(/^\/scent-notes\/.+\.webp$/);
    // A note the library has no photo for gets none, never a wrong one.
    expect(v.stages[0]?.notes[1]?.photo).toBeNull();
  });

  it("shows nothing it has no data for", () => {
    const v = buildDealView({ ...offer, attributes: [] }, "ar");
    expect(v.facts).toEqual([]);
    expect(v.lead).toBeNull();
    expect(v.stages).toEqual([]);
  });
});

describe("clockText", () => {
  it("counts minutes and seconds down to zero, never below", () => {
    expect(clockText(9 * 60_000 + 42_000)).toBe("09:42");
    expect(clockText(500)).toBe("00:01");
    expect(clockText(-5000)).toBe("00:00");
  });
});
