import { describe, expect, it } from "vitest";
import { quickModes, quickPlan, signed } from "./stock-quick-edit";
import type { StockLane } from "./stock-today";

// Envoy in the screenshot: 3 on the shelf, confirmed orders hold 10, so −7 left.
const envoy: StockLane = { onHand: 3, reserved: 10, left: -7, today: 0, waiting: 0 };

describe("quickPlan", () => {
    it("adding raises the shelf; confirmed orders keep their units", () => {
        expect(quickPlan(envoy, "new", "add", 10)).toEqual({ write: { kind: "add", delta: 10 }, onHandAfter: 13, leftAfter: 3 });
    });

    it("counting sets the shelf; left is the count minus what confirmed orders hold", () => {
        expect(quickPlan(envoy, "new", "count", 13)).toEqual({ write: { kind: "count", counted: 13 }, onHandAfter: 13, leftAfter: 3 });
        expect(quickPlan(envoy, "new", "count", 0)).toEqual({ write: { kind: "count", counted: 0 }, onHandAfter: 0, leftAfter: -10 });
    });

    it("a count fixes a shelf below zero", () => {
        const lane: StockLane = { onHand: -45, reserved: 0, left: -45, today: 0, waiting: 0 };
        expect(quickPlan(lane, "new", "count", 6)?.leftAfter).toBe(6);
    });

    it("writes nothing for a change that changes nothing or a bad number", () => {
        expect(quickPlan(envoy, "new", "add", 0)).toBeNull();
        expect(quickPlan(envoy, "new", "count", 3)).toBeNull();
        expect(quickPlan(envoy, "new", "add", -2)).toBeNull();
        expect(quickPlan(envoy, "new", "add", 1.5)).toBeNull();
    });

    it("open box is only counted, never added to", () => {
        const ob: StockLane = { onHand: 4, reserved: 1, left: 3, today: 0, waiting: 0 };
        expect(quickModes("open_box")).toEqual(["count"]);
        expect(quickPlan(ob, "open_box", "add", 2)).toBeNull();
        expect(quickPlan(ob, "open_box", "count", 6)).toEqual({ write: { kind: "count", counted: 6 }, onHandAfter: 6, leftAfter: 5 });
    });
});

describe("signed", () => {
    it("uses a real minus sign", () => {
        expect(signed(-7)).toBe("−7");
        expect(signed(0)).toBe("0");
    });
});
