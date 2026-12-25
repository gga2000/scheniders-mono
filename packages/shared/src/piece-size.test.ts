import { describe, expect, it } from "vitest";
import { leadTimeLine, pieceSizeFromDimensions, pieceSizeFromMeta, pieceSizeLine, pieceSizeNamed, readDimensions, writeDimensions } from "./piece-size";

describe("piece size", () => {
  it("keeps the front the merchant wrote: a fridge deeper than it is wide", () => {
    const fridge = { width_cm: 60, depth_cm: 68, height_cm: 180 };
    expect(writeDimensions(fridge)).toEqual(fridge);
    expect(pieceSizeFromDimensions(writeDimensions(fridge))).toEqual(fridge);
    expect(readDimensions({ width_cm: null, depth_cm: null, height_cm: 180 })).toEqual({ width_cm: null, depth_cm: null, height_cm: 180 });
    expect(writeDimensions({ width_cm: null, depth_cm: 0, height_cm: null })).toBeNull();
  });

  it("reads a product saved before the front was asked for: the long side across", () => {
    expect(pieceSizeFromDimensions({ length: 96, width: 230, height: 82 })).toEqual({ width_cm: 230, depth_cm: 96, height_cm: 82 });
    expect(pieceSizeFromDimensions({ length: 230, width: 96, height: 82 })).toEqual({ width_cm: 230, depth_cm: 96, height_cm: 82 });
    expect(pieceSizeFromDimensions({ width: 90, height: "45" })).toEqual({ width_cm: 90, depth_cm: null, height_cm: 45 });
  });

  it("has no size without a width or with nonsense", () => {
    expect(pieceSizeFromDimensions(null)).toBeNull();
    expect(pieceSizeFromDimensions({ height: 80 })).toBeNull();
    expect(pieceSizeFromDimensions({ width: -3 })).toBeNull();
    expect(pieceSizeFromDimensions({ width: "wide" })).toBeNull();
    expect(pieceSizeFromDimensions([1, 2])).toBeNull();
    expect(pieceSizeFromDimensions({ width_cm: null, depth_cm: 40, height_cm: 90 })).toBeNull();
  });

  it("reads a size option's own size", () => {
    expect(pieceSizeFromMeta({ label: "مقعدين", width_cm: 190, depth_cm: 96, height_cm: 82 })).toEqual({ width_cm: 190, depth_cm: 96, height_cm: 82 });
    expect(pieceSizeFromMeta({ label: "M", measurement: "190 سم" })).toBeNull();
  });

  it("says the size the short way", () => {
    expect(pieceSizeLine({ width_cm: 230, depth_cm: 96, height_cm: 82 }, "ar")).toBe("230 × 96 سم");
    expect(pieceSizeLine({ width_cm: 90, depth_cm: null, height_cm: 45 }, "en")).toBe("90 × 45 cm");
    expect(pieceSizeLine({ width_cm: 90, depth_cm: null, height_cm: null }, "ar")).toBe("90 سم");
  });

  it("names every side it was given", () => {
    expect(pieceSizeNamed({ width_cm: 60, depth_cm: 68, height_cm: 180 }, "ar")).toBe("عرض 60 × عمق 68 × ارتفاع 180 سم");
    expect(pieceSizeNamed({ width_cm: 60, depth_cm: null, height_cm: 85.5 }, "en")).toBe("W 60 × H 85.5 cm");
    expect(pieceSizeNamed({ width_cm: null, depth_cm: null, height_cm: null }, "ar")).toBeNull();
  });
});

describe("lead time", () => {
  it("is the merchant's own days, only when made to order", () => {
    expect(leadTimeLine({ made_to_order: true, lead_days_min: 10, lead_days_max: 14 }, "ar")).toBe("تنصنع خلال 10 إلى 14 يوم");
    expect(leadTimeLine({ made_to_order: true, lead_days_min: 3, lead_days_max: 5 }, "ar")).toBe("تنصنع خلال 3 إلى 5 أيام");
    expect(leadTimeLine({ made_to_order: true, lead_days_min: 7, lead_days_max: 7 }, "ar")).toBe("تنصنع خلال 7 أيام");
    expect(leadTimeLine({ made_to_order: true, lead_days_min: 2, lead_days_max: null }, "ar")).toBe("تنصنع خلال يومين");
    expect(leadTimeLine({ made_to_order: true, lead_days_min: 10, lead_days_max: 14 }, "en")).toBe("Made in 10–14 days");
  });

  it("says nothing it was not told", () => {
    expect(leadTimeLine({ made_to_order: false, lead_days_min: 10, lead_days_max: 14 }, "ar")).toBeNull();
    expect(leadTimeLine({ made_to_order: true }, "ar")).toBeNull();
    expect(leadTimeLine({ made_to_order: true, lead_days_min: 14, lead_days_max: 10 }, "ar")).toBeNull();
  });
});
