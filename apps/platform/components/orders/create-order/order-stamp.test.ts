import { describe, expect, it } from "vitest";
import { formatOrderStamp, parseOrderStamp } from "./order-stamp";

describe("order stamp", () => {
    it("writes yyyy/mm/dd hh:mm in 24-hour time", () => {
        expect(formatOrderStamp(new Date(2026, 11, 8, 9, 5))).toBe("2026/12/08 09:05");
        expect(formatOrderStamp(new Date(2026, 0, 1, 21, 40))).toBe("2026/01/01 21:40");
    });

    it("reads what it writes, and loose typing", () => {
        expect(parseOrderStamp("2026/12/08 09:40")).toEqual(new Date(2026, 11, 8, 9, 40));
        expect(parseOrderStamp(" 2026-12-8  9:40 ")).toEqual(new Date(2026, 11, 8, 9, 40));
        expect(parseOrderStamp("٢٠٢٦/١٢/٠٨ ٠٩:٤٠")).toEqual(new Date(2026, 11, 8, 9, 40));
    });

    it("refuses half or impossible dates", () => {
        expect(parseOrderStamp("2026/12/08")).toBeNull();
        expect(parseOrderStamp("2026/02/30 10:00")).toBeNull();
        expect(parseOrderStamp("2026/13/01 10:00")).toBeNull();
        expect(parseOrderStamp("2026/12/08 24:00")).toBeNull();
        expect(parseOrderStamp("2026/12/08 10:60")).toBeNull();
    });
});
