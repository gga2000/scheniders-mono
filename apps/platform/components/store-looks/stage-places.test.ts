import { describe, expect, it } from "vitest";
import { COMPUTER, PHONE, placeDevices, type Place, type Size } from "./stage-places";

const right = (place: Place, size: Size) => place.x + size.width * place.scale;
const bottom = (place: Place, size: Size) => place.y + size.height * place.scale;

const stages: Size[] = [
    { width: 680, height: 700 },
    { width: 936, height: 768 },
    { width: 1096, height: 900 },
    { width: 1576, height: 1080 },
    { width: 2200, height: 1300 },
];

describe("the phone and the computer on the stage", () => {
    it.each(stages)("keeps both whole, clear of the buttons, on $width × $height", (stage) => {
        const { phone, computer } = placeDevices(stage, "phone", false);
        for (const [place, size] of [[phone, PHONE], [computer, COMPUTER]] as const) {
            expect(place.x).toBeGreaterThanOrEqual(27);
            expect(right(place, size)).toBeLessThanOrEqual(stage.width - 27);
            expect(place.y).toBeGreaterThanOrEqual(87);
            expect(bottom(place, size)).toBeLessThanOrEqual(stage.height - 95);
        }
        // The phone stands in front of the computer's edge, not over its page.
        expect(right(computer, COMPUTER) - phone.x).toBeCloseTo(76, 0);
    });

    it.each(stages)("gives the computer the whole stage when it is in front, on $width × $height", (stage) => {
        const front = placeDevices(stage, "computer", false);
        expect(front.computer.scale).toBeGreaterThan(placeDevices(stage, "phone", false).computer.scale);
        expect(right(front.computer, COMPUTER)).toBeLessThanOrEqual(stage.width - 27);
        expect(front.phone.x).toBeGreaterThan(stage.width);
    });

    it("stands a phone alone in the middle, no larger than a real one", () => {
        const { phone } = placeDevices({ width: 1576, height: 1400 }, "phone", true);
        expect(phone.scale).toBe(1);
        expect(phone.x).toBe((1576 - PHONE.width) / 2);
    });
});
