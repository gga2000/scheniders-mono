import { describe, expect, it } from "vitest";
import type { ResolvedProductAttribute } from "@scheniders/shared";
import { attributeLabel, attributeValueText, keySpecLine } from "./key-spec";

const amount = (value: number, name: Record<string, string>, unit?: Record<string, string>) =>
  ({ kind: "range", value, def: { id: "d", key: "k", name_i18n: name, unit_i18n: unit, range_min: 0, range_max: 9999 } }) as unknown as ResolvedProductAttribute;

const MONTHS = { ar: "شهر", en: "months" };

describe("an amount and its unit", () => {
  it("counts from three to ten in the plural, as Arabic does", () => {
    const said = (n: number, locale: "ar" | "en" = "ar") => attributeValueText(amount(n, { ar: "الضمان" }, MONTHS), locale);
    expect([1, 3, 6, 10, 11, 24, 2.5].map((n) => said(n))).toEqual(["1 شهر", "3 أشهر", "6 أشهر", "10 أشهر", "11 شهر", "24 شهر", "2.5 شهر"]);
    expect(said(6, "en")).toBe("6 months");
    // A unit that does not change is left alone.
    expect(attributeValueText(amount(5, { ar: "الحجم" }, { ar: "مل" }), "ar")).toBe("5 مل");
  });

  it("says the unit once: beside the number, not in the name as well", () => {
    const label = (name: Record<string, string>, unit?: Record<string, string>) => attributeLabel(amount(5, name, unit), "ar");
    expect(label({ ar: "الضمان (شهر)", en: "Warranty (months)" }, MONTHS)).toBe("الضمان");
    // Written in full in one language and short in the other.
    expect(label({ ar: "البطارية (مللي أمبير)", en: "Battery (mAh)" }, { ar: "mAh", en: "mAh" })).toBe("البطارية");
    // Brackets that say something else stay.
    expect(label({ ar: "الوزن (ويا العلبة)" }, { ar: "كغم" })).toBe("الوزن (ويا العلبة)");
    expect(label({ ar: "التقييم (من 5)" })).toBe("التقييم (من 5)");
  });

  it("names a bare number on a card", () => {
    expect(keySpecLine([amount(6, { ar: "الضمان" }, MONTHS)], "k", "ar")).toBe("الضمان 6 أشهر");
  });
});
