import { describe, expect, it } from "vitest";
import { IRAQ_GOVERNORATES } from "@scheniders/shared";
import { normalizeGovernorate } from "./governorate-normalize";

describe("normalizeGovernorate", () => {
    it.each(IRAQ_GOVERNORATES.map((g) => [g.oms_code, g.code] as const))("reads the code orders store: %s is %s", (stored, code) => {
        expect(normalizeGovernorate(stored)).toBe(code);
    });

    it("keeps an unknown place as its own group", () => {
        expect(normalizeGovernorate("somewhere")).toBe("SOMEWHERE");
    });
});
