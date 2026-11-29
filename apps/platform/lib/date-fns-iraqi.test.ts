import { describe, expect, it } from "vitest";
import { format } from "date-fns";
import { arIQ } from "./date-fns-iraqi";

describe("arIQ", () => {
    it("names the month the Iraqi way in every width", () => {
        const d = new Date(2026, 10, 29);
        expect(format(d, "d MMM", { locale: arIQ })).toBe("29 تشرين الثاني");
        expect(format(d, "d MMMM yyyy", { locale: arIQ })).toBe("29 تشرين الثاني 2026");
        expect(format(new Date(2026, 0, 3), "MMM", { locale: arIQ })).toBe("كانون الثاني");
    });

    it("keeps the rest of date-fns Arabic", () => {
        expect(format(new Date(2026, 10, 29), "EEEE", { locale: arIQ })).toBe("الأحد");
    });
});
