import { describe, expect, it } from "vitest";
import { SHORTEST, TALLEST, hangs, lengthIn, lengthsFor, placeOf, within } from "./reach";

describe("where a dress ends on her", () => {
  it("the same dress ends lower on a shorter woman", () => {
    expect(placeOf(126, 150)).toBe("floor");
    expect(placeOf(126, 160)).toBe("ankle");
    expect(placeOf(126, 175)).toBe("calf");
  });

  it("every height can be pulled from over the knee to the floor", () => {
    for (let height = SHORTEST; height <= TALLEST; height++) {
      const [least, most] = lengthsFor(height);
      const places = new Set(Array.from({ length: most - least + 1 }, (_, i) => placeOf(least + i, height)));
      expect([...places], `at ${height}`).toEqual(["above", "knee", "calf", "ankle", "floor", "drags"]);
      expect(within(10, height)).toBe(least);
      expect(within(300, height)).toBe(most);
    }
  });
});

describe("a dress's own length", () => {
  it("is read from the shop's words, in any language and digits", () => {
    expect(lengthIn({ name: "نفنوف كتان", description: "الطول 118 سم" })).toBe(118);
    expect(lengthIn({ name: "نفنوف طوله ١٢٠ سم" })).toBe(120);
    expect(lengthIn({ name: "Linen dress", short_description: "Length: 105 cm" })).toBe(105);
    expect(lengthIn({ name: "Dress", description: "95cm long" })).toBe(95);
  });

  it("another number is not taken for it", () => {
    expect(lengthIn({ name: "نفنوف", description: "العرض 118 سم" })).toBeNull();
    expect(lengthIn({ name: "نفنوف", description: "طول الردن 60 سم" })).toBeNull();
    expect(lengthIn({ name: "نفنوف" })).toBeNull();
  });

  it("belongs to what hangs", () => {
    expect(["نفنوف سهرة", "عباية سوداء", "تنورة جلد", "Maxi dress"].map((name) => hangs({ name }))).toEqual([true, true, true, true]);
    expect(["جنطة", "قميص", "Belt"].map((name) => hangs({ name }))).toEqual([false, false, false]);
  });
});
