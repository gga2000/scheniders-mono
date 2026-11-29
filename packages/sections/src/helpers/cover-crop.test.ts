import { describe, expect, it } from "vitest";
import { coverCrop } from "./cover-crop";

describe("coverCrop: the merchant's dots on a photo that covers its box", () => {
  it("leaves a photo of the box's own shape uncut, each dot where it was set", () => {
    const crop = coverCrop({ width: 800, height: 1000 }, { width: 400, height: 500 }, [{ x: 30, y: 60 }]);
    expect(crop.objectPosition).toBe("50% 50%");
    expect(crop.points).toEqual([{ x: 30, y: 60 }]);
  });

  it("moves a dot with the cut when a square photo fills a 4:5 card", () => {
    // 500 × 500 drawn, 400 shown: 50 px cut from each side.
    const crop = coverCrop({ width: 1000, height: 1000 }, { width: 400, height: 500 }, [
      { x: 30, y: 50 },
      { x: 40, y: 20 },
    ]);
    expect(crop.objectPosition).toBe("50% 50%");
    expect(crop.points).toEqual([
      { x: 25, y: 50 },
      { x: 37.5, y: 20 },
    ]);
  });

  it("slides a wide room photo on a phone to keep the dotted pieces in view", () => {
    // 1050 × 700 drawn in a 390 × 700 box; the pieces sit at the photo's right.
    const crop = coverCrop({ width: 1500, height: 1000 }, { width: 390, height: 700 }, [
      { x: 80, y: 50 },
      { x: 90, y: 60 },
    ]);
    const [a, b] = crop.points;
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    // Both at least 22 px inside the box.
    for (const p of [a, b]) {
      expect((p?.x ?? 0) * 3.9).toBeGreaterThanOrEqual(22 - 0.1);
      expect((p?.x ?? 0) * 3.9).toBeLessThanOrEqual(390 - 22 + 0.1);
    }
    expect(Number.parseFloat(crop.objectPosition)).toBeGreaterThan(50);
  });

  it("keeps as many dots as the box can hold when they spread wider, and drops the rest", () => {
    const crop = coverCrop({ width: 1500, height: 1000 }, { width: 390, height: 700 }, [
      { x: 5, y: 50 },
      { x: 12, y: 50 },
      { x: 95, y: 50 },
    ]);
    expect(crop.points.filter(Boolean)).toHaveLength(2);
    expect(crop.points[2]).toBeNull();
  });

  it("cuts a tall photo from the top and bottom on a wide screen", () => {
    const crop = coverCrop({ width: 1000, height: 1250 }, { width: 1280, height: 700 }, [{ x: 50, y: 85 }]);
    const [p] = crop.points;
    expect(p).not.toBeNull();
    expect(p?.x).toBe(50);
    expect((p?.y ?? 0) * 7).toBeLessThanOrEqual(700 - 22 + 0.1);
    expect(crop.objectPosition.startsWith("50% ")).toBe(true);
  });

  it("keeps every dot whole when a phone photo's dots spread too far for their full targets", () => {
    // A 4:5 room on a 1280 × 672 screen: 1280 × 1600 drawn, 672 shown. The
    // dots span 640 px, more than the box less a 22 px margin each side.
    const crop = coverCrop({ width: 896, height: 1120 }, { width: 1280, height: 672 }, [
      { x: 40, y: 52 },
      { x: 72, y: 78 },
      { x: 68, y: 38 },
    ]);
    expect(crop.points.every(Boolean)).toBe(true);
    for (const p of crop.points) {
      expect((p?.y ?? 0) * 6.72).toBeGreaterThanOrEqual(12 - 0.1);
      expect((p?.y ?? 0) * 6.72).toBeLessThanOrEqual(672 - 12 + 0.1);
    }
  });

  it("cuts evenly with no dot, as object-fit: cover does", () => {
    expect(coverCrop({ width: 1500, height: 1000 }, { width: 390, height: 700 }, []).objectPosition).toBe("50% 50%");
  });
});
