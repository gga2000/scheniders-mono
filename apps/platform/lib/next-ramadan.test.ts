import { describe, expect, it } from "vitest";
import { nextRamadan } from "./next-ramadan";

describe("nextRamadan", () => {
    it("gives the coming one, never a past one", () => {
        expect(nextRamadan(new Date("2026-12-24T12:00:00Z"))).toEqual({ start: "2027-02-08", end: "2027-03-09" });
    });

    it("gives the whole month while it is running", () => {
        expect(nextRamadan(new Date("2027-02-20T12:00:00Z"))).toEqual({ start: "2027-02-08", end: "2027-03-09" });
    });
});
