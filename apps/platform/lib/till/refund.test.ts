import { describe, expect, it } from "vitest";
import { refundPinReason } from "./refund";

const rule = { is_manager: false, pin_always: false, return_days: 7 };
const NOW = new Date("2026-12-25T10:00:00Z");

describe("refundPinReason", () => {
    it("asks for a PIN when the shop's rule says so", () => {
        expect(refundPinReason({ ...rule, pin_always: true }, "2026-12-25T08:00:00Z", NOW)).toBe("always");
        expect(refundPinReason(rule, "2026-12-25T08:00:00Z", NOW)).toBeNull();
    });

    it("counts Baghdad days, the last return day included", () => {
        // 18 Dec 00:30 in Baghdad: 7 days ago. An hour earlier it was the 17th.
        expect(refundPinReason(rule, "2026-12-17T21:30:00Z", NOW)).toBeNull();
        expect(refundPinReason(rule, "2026-12-17T20:30:00Z", NOW)).toBe("late");
    });

    it("never asks a manager", () => {
        expect(refundPinReason({ ...rule, is_manager: true, pin_always: true }, "2026-01-01T08:00:00Z", NOW)).toBeNull();
    });
});
