import { describe, expect, it } from "vitest";
import { statusRowFit } from "./status-row-fit";

describe("statusRowFit", () => {
    it("keeps every chip when they fit beside the toggle", () => {
        // 100 (toggle) + 3 × (8 + 100) = 424
        expect(statusRowFit([100, 100, 100], 424, 8, 100)).toBe(3);
    });

    it("stops at the first chip that would push the toggle past the edge", () => {
        expect(statusRowFit([100, 100, 100], 423, 8, 100)).toBe(2);
    });

    it("never splits the order: a later small chip does not jump a big one", () => {
        expect(statusRowFit([100, 300, 20], 330, 8, 100)).toBe(1);
    });

    it("a group that rendered nothing takes no room and no gap", () => {
        expect(statusRowFit([100, 0, 100], 316, 8, 100)).toBe(3);
    });

    it("keeps none when even the first chip does not fit", () => {
        expect(statusRowFit([150], 200, 8, 100)).toBe(0);
    });
});
