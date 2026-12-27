import { describe, expect, it } from "vitest";
import { stillWaits, waitingBeforeRange } from "./waiting-before";

describe("orders waiting from before today", () => {
    it("ends where the Baghdad day starts and looks back 30 days", () => {
        expect(waitingBeforeRange("2026-12-25")).toEqual({
            from: "2026-11-24T21:00:00.000Z",
            until: "2026-12-24T21:00:00.000Z",
        });
    });

    it("counts an order nobody confirmed or closed, and no other", () => {
        expect((["new", "contacted", "confirmed", "in_transit", "delivered", "completed", "cancelled", "rejected", "pending_checkout"] as const)
            .filter((status) => stillWaits({ status }, "2026-12-25"))).toEqual(["new", "contacted"]);
    });

    it("lets go of an order parked for today or later, and keeps one whose day has passed", () => {
        const waits = (scheduled_date: string | null) => stillWaits({ status: "new", scheduled_date }, "2026-12-25");
        expect([waits(null), waits("2026-12-24"), waits("2026-12-25"), waits("2026-12-28")]).toEqual([true, true, false, false]);
    });
});
