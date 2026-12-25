import { describe, expect, it } from "vitest";
import { takeInTargets } from "./take-in-targets";

const orders = [{ id: "refused" }, { id: "silent" }, { id: "late" }];
const courier = (id: string) => ({ refused: "رفض الاستلام", late: "مؤجل" })[id] ?? "";

describe("takeInTargets", () => {
    it("files each parcel with the courier's own reason, and the asked one only where there is none", () => {
        const { targets, noReason } = takeInTargets(orders, courier, "المنتج ما عجبه", "restock");
        expect(targets.map((t) => [t.order.id, t.reasonLabel, t.dest])).toEqual([
            ["refused", "رفض الاستلام", "restock"],
            ["silent", "المنتج ما عجبه", "restock"],
            ["late", "مؤجل", "restock"],
        ]);
        expect(noReason).toEqual([]);
    });

    it("never files a parcel without a reason", () => {
        const { targets, noReason } = takeInTargets(orders, courier, "", "write_off");
        expect(targets.map((t) => t.order.id)).toEqual(["refused", "late"]);
        expect(noReason).toEqual([{ id: "silent" }]);
    });
});
