import { describe, expect, it } from "vitest";
import { shutAgain, shutUntil } from "./shutter";

const at = (time: string) => new Date(`2026-12-31T${time}+03:00`);

describe("until when the shutter is down", () => {
    it("rounds up to the next five minutes", () => {
        expect(shutUntil("half", at("10:02:10"))).toEqual(at("10:35:00"));
        expect(shutUntil("hour", at("10:00:00"))).toEqual(at("11:00:00"));
        expect(shutUntil("two", at("22:59:00"))).toEqual(new Date("2027-01-01T01:00:00+03:00"));
    });

    it("means the coming morning, after midnight too", () => {
        expect(shutUntil("morning", at("21:30:00"))).toEqual(new Date("2027-01-01T09:00:00+03:00"));
        expect(shutUntil("morning", at("08:00:00"))).toEqual(new Date("2027-01-01T09:00:00+03:00"));
        expect(shutUntil("morning", at("02:15:00"))).toEqual(at("09:00:00"));
    });

    it("comes down again until the same time, never for less than half an hour", () => {
        expect(shutAgain(at("12:00:00").toISOString(), at("10:00:00"))).toEqual(at("12:00:00"));
        expect(shutAgain(at("10:05:00").toISOString(), at("10:00:00"))).toEqual(at("10:30:00"));
    });
});
