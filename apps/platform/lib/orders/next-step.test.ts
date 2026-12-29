import { describe, expect, it } from "vitest";
import { nextStepOf } from "./next-step";

describe("nextStepOf", () => {
    it("names the status the card's main button moves the order to", () => {
        expect(nextStepOf({ status: "new" }, false)).toBe("contacted");
        expect(nextStepOf({ status: "contacted" }, false)).toBe("confirmed");
        expect(nextStepOf({ status: "no_response" }, false)).toBe("confirmed");
        expect(nextStepOf({ status: "confirmed" }, false)).toBe("in_transit");
        expect(nextStepOf({ status: "in_transit" }, false)).toBe("delivered");
        expect(nextStepOf({ status: "delivered" }, false)).toBe("completed");
        expect(nextStepOf({ status: "return_pending" }, true)).toBe("refund_delivered");
    });

    it("has none where the card shows no move-on button, so the buttons share the dock", () => {
        expect(nextStepOf({ status: "confirmed", is_test: true }, false)).toBeNull();
        expect(nextStepOf({ status: "return_pending" }, false)).toBeNull();
        for (const status of ["cancelled", "rejected", "completed", "refund_delivered", "refund_failed"] as const) {
            expect(nextStepOf({ status }, false)).toBeNull();
        }
    });
});
