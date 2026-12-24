import { describe, it, expect } from "vitest";
import { buildStatusUpdate, keepsReason } from "./status-update";

describe("buildStatusUpdate", () => {
    it("leaves the delivery date to the database", () => {
        expect(buildStatusUpdate("delivered", {})).not.toHaveProperty("delivered_at");
    });

    it("clears a sale's reason when it moves on", () => {
        expect(buildStatusUpdate("in_transit", {})).toMatchObject({ rejection_reason: null, reason_id: null });
    });

    it("keeps the reason a refund or replacement was made for", () => {
        const sent = buildStatusUpdate("in_transit", { keepReason: keepsReason({ is_return: true, is_replacement: false }) });
        expect(sent).not.toHaveProperty("rejection_reason");
        expect(sent).not.toHaveProperty("reason_id");
        expect(keepsReason({ is_return: false, is_replacement: true })).toBe(true);
        expect(keepsReason({ is_return: false, is_replacement: false })).toBe(false);
    });

    it("still writes a reason given with the change", () => {
        expect(buildStatusUpdate("cancelled", { rejectionReason: "x", rejectionReasonId: "r1", keepReason: true }))
            .toMatchObject({ rejection_reason: "x", reason_id: "r1" });
    });
});
