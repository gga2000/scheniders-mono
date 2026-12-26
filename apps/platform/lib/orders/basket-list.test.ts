import { describe, expect, it } from "vitest";
import { ar } from "@/lib/i18n-baskets";
import { lookup, interpolate } from "@/lib/translate";
import { basketAgo, basketState } from "./basket-list";

const NOW = Date.parse("2026-12-25T12:00:00Z");
const t = (key: string, vars?: Record<string, string | number>) => interpolate(lookup(ar, "ar", key, vars) ?? key, vars);
const row = (over: Partial<Parameters<typeof basketState>[0]> = {}) => ({ ordered_at: null, last_opened_at: null, expires_at: "2026-12-28T12:00:00Z", ...over });

describe("the baskets list", () => {
    it("tells the furthest each basket got", () => {
        expect(basketState(row(), NOW)).toBe("sent");
        expect(basketState(row({ last_opened_at: "2026-12-25T11:00:00Z" }), NOW)).toBe("opened");
        expect(basketState(row({ last_opened_at: "2026-12-22T11:00:00Z", expires_at: "2026-12-25T12:00:00Z" }), NOW)).toBe("ended");
        expect(basketState(row({ ordered_at: "2026-12-22T11:00:00Z", expires_at: "2026-12-24T12:00:00Z" }), NOW)).toBe("ordered");
    });

    it.each([
        [20, "هسه"],
        [60, "قبل دقيقة"],
        [4 * 60, "قبل 4 دقايق"],
        [15 * 60, "قبل 15 دقيقة"],
        [2 * 3600, "قبل ساعتين"],
        [50 * 3600, "قبل يومين"],
        // Another computer's clock runs a little ahead.
        [-30, "هسه"],
    ])("%s seconds ago", (seconds, words) => {
        expect(basketAgo(new Date(NOW - seconds * 1000).toISOString(), NOW, t)).toBe(words);
    });
});
