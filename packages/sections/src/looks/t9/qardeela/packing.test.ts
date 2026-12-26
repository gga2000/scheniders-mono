import { describe, expect, it } from "vitest";
import { FITS, packed } from "./packing";

describe("things in a gift box", () => {
  it.each(Array.from({ length: FITS }, (_, i) => i + 1))("%i of them lie inside it, each with a place of its own", (count) => {
    const lies = packed(count);
    expect(lies).toHaveLength(count);
    for (const { x, y, w } of lies) {
      expect(x - w / 2).toBeGreaterThan(0);
      expect(x + w / 2).toBeLessThan(1);
      expect(Math.min(y, 1 - y)).toBeGreaterThan(0.1);
    }
    expect(new Set(lies.map(({ x, y }) => `${x} ${y}`)).size).toBe(count);
  });

  it("holds an empty box and one that is asked for too much", () => {
    expect(packed(0)).toEqual([]);
    expect(packed(FITS + 3)).toHaveLength(FITS);
  });
});
