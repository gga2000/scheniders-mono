import { describe, expect, it } from "vitest";
import { statementPaidAt } from "./paid-at";

const now = Date.parse("2026-12-24T12:00:00Z");

describe("statementPaidAt", () => {
    it("reads the header as Baghdad time", () => {
        expect(statementPaidAt("2026-11-30 23:10:12", now)).toBe("2026-11-30T20:10:12.000Z");
        expect(statementPaidAt("2026-11-30", now)).toBe("2026-11-30T09:00:00.000Z");
    });

    it("answers null for no day, a broken one, or one still to come", () => {
        expect(statementPaidAt(undefined, now)).toBeNull();
        expect(statementPaidAt("تاريخ الدفع", now)).toBeNull();
        expect(statementPaidAt("2026-13-40", now)).toBeNull();
        expect(statementPaidAt("2026-12-25 10:00:00", now)).toBeNull();
    });
});
