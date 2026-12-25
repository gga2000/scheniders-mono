import { describe, expect, it } from "vitest";
import { offersStatus } from "./offered-status";

describe("offersStatus", () => {
    it("never offers «متروكة» for a real order", () => {
        for (const current of ["new", "contacted", "confirmed", "in_transit", "no_response", "cancelled"] as const) {
            expect(offersStatus("pending_checkout", current)).toBe(false);
        }
    });

    it("still shows it on a checkout nobody finished, and offers every other status", () => {
        expect(offersStatus("pending_checkout", "pending_checkout")).toBe(true);
        expect(offersStatus("new", "pending_checkout")).toBe(true);
        expect(offersStatus("suspended", "confirmed")).toBe(true);
    });
});
