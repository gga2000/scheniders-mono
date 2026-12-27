import { describe, expect, it } from "vitest";
import { flawOf, type GreyPicture } from "./photo-check";

/** Thin lines on a wall, as writing has: `soft` pixels from dark to light at each edge. */
function picture(soft: number, bright: number): GreyPicture {
    const size = 400;
    const light = new Float32Array(size * size);
    for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
            const inStripe = x % 40;
            const up = Math.min(1, Math.max(0, inStripe / soft));
            const down = Math.min(1, Math.max(0, (inStripe - Math.max(4, soft)) / soft));
            light[y * size + x] = bright * (0.4 + 0.6 * (up - down));
        }
    }
    return { width: size, height: size, light };
}

describe("what the phone finds wrong with a photo", () => {
    it("lets a sharp and bright one pass", () => expect(flawOf(picture(1, 220))).toBeNull());
    it("finds a dark one", () => expect(flawOf(picture(1, 60))).toBe("dark"));
    it("finds a blurry one", () => expect(flawOf(picture(20, 220))).toBe("blurry"));
    it("says nothing of an empty wall", () => expect(flawOf({ width: 100, height: 100, light: new Float32Array(10_000).fill(200) })).toBeNull());
});
