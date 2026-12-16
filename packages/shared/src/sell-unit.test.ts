import { describe, expect, it } from "vitest";
import { productSoldBy, amountOf, perStepLabel, qtyLabel, formatAmount, lineQuantityText, priceForStep, pricePerUnit, soldBy, stepsFor } from "./sell-unit";

describe("sell by kilo, metre or litre", () => {
  it("reads a line's unit, else by the piece", () => {
    expect(soldBy({ unit: "kg", unit_step: 0.25 })).toEqual({ unit: "kg", step: 0.25 });
    expect(soldBy({ unit: "kg", unit_step: "0.5" })).toEqual({ unit: "kg", step: 0.5 });
    expect(soldBy({ unit: "box", unit_step: 1 })).toBeNull();
    expect(soldBy({ unit: "kg", unit_step: 0 })).toBeNull();
    expect(soldBy({})).toBeNull();
  });

  it("reads a product's own columns", () => {
    expect(productSoldBy({ sell_unit: "kg", unit_step: "0.25" })).toEqual({ unit: "kg", step: 0.25 });
    expect(productSoldBy({ sell_unit: null, unit_step: null })).toBeNull();
  });

  it("turns steps into amounts and back without float noise", () => {
    expect(amountOf(3, 0.1)).toBe(0.3);
    expect(amountOf(6, 0.25)).toBe(1.5);
    expect(stepsFor(1.5, 0.25)).toBe(6);
    expect(stepsFor(0.3, 0.1)).toBe(3);
  });

  it("keeps prices in whole dinars", () => {
    expect(priceForStep(12000, 0.25)).toBe(3000);
    expect(pricePerUnit(3000, 0.25)).toBe(12000);
  });

  it("says small amounts in grams and centimetres", () => {
    expect(formatAmount(0.75, "kg")).toBe("750 غم");
    expect(formatAmount(0.5, "m")).toBe("50 سم");
    expect(formatAmount(1.5, "kg")).toBe("1.5 كغم");
    expect(formatAmount(2, "m", "en")).toBe("2 m");
  });

  it("writes a line's quantity", () => {
    expect(lineQuantityText({ quantity: 3 })).toBe("×3");
    expect(lineQuantityText({ quantity: 6, unit: "kg", unit_step: 0.25 })).toBe("1.5 كغم");
    expect(lineQuantityText({ quantity: 1, unit: "l", unit_step: 0.5 })).toBe("500 مل");
  });

  it("labels the store quantity box and price", () => {
    expect(qtyLabel({ sell_unit: "kg", unit_step: 0.25 }, 3, "ar")).toBe("750 غم");
    expect(qtyLabel({}, 3, "ar")).toBe("3");
    expect(perStepLabel({ sell_unit: "m", unit_step: 0.5 }, "ar")).toBe("لكل 50 سم");
    expect(perStepLabel({}, "en")).toBeNull();
  });
});
