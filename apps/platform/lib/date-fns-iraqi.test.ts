import { describe, expect, it } from "vitest";
import { format, formatDistance } from "date-fns";
import { arIQ } from "./date-fns-iraqi";

describe("arIQ", () => {
    it("names the month the Iraqi way in every width", () => {
        const d = new Date(2026, 10, 29);
        expect(format(d, "d MMM", { locale: arIQ })).toBe("29 تشرين الثاني");
        expect(format(d, "d MMMM yyyy", { locale: arIQ })).toBe("29 تشرين الثاني 2026");
        expect(format(new Date(2026, 0, 3), "MMM", { locale: arIQ })).toBe("كانون الثاني");
    });

    it("says how long ago in Iraqi words", () => {
        const now = new Date(2026, 10, 29, 12, 0, 0);
        const ago = (ms: number) => formatDistance(new Date(now.getTime() - ms), now, { addSuffix: true, locale: arIQ });
        expect(ago(10_000)).toBe("هسه");
        expect(ago(60_000)).toBe("قبل دقيقة");
        expect(ago(2 * 60_000)).toBe("قبل دقيقتين");
        expect(ago(5 * 60_000)).toBe("قبل 5 دقائق");
        expect(ago(12 * 60_000)).toBe("قبل 12 دقيقة");
        expect(ago(3 * 86_400_000)).toBe("قبل 3 أيام");
        expect(formatDistance(new Date(now.getTime() + 2 * 86_400_000), now, { addSuffix: true, locale: arIQ })).toBe("بعد يومين");
    });

    it("keeps the rest of date-fns Arabic", () => {
        expect(format(new Date(2026, 10, 29), "EEEE", { locale: arIQ })).toBe("الأحد");
    });
});
