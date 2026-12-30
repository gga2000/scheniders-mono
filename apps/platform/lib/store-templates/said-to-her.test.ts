/**
 * A shop on the abaya look opens speaking to a woman, whatever its trade: the
 * words it starts with are said by the same list as the lines the store prints
 * by itself (@scheniders/shared/to-her). A line one of them left to a man would
 * stand on the shop's first day between lines to a woman.
 */

import { describe, expect, it } from "vitest";
import { saidToHer } from "@scheniders/shared/to-her";
import { buildStarterStoreConfigV2 } from "@/lib/starter-store";
import { CONTENT_PACKS } from "./content-packs";

/** Every Arabic line in a value. */
function arabicIn(value: unknown): string[] {
    if (Array.isArray(value)) return value.flatMap(arabicIn);
    if (typeof value !== "object" || value === null) return [];
    return Object.entries(value).flatMap(([key, v]) => (key === "ar" && typeof v === "string" ? [v] : arabicIn(v)));
}

const opened = (templateId: string, packId: string) => arabicIn(buildStarterStoreConfigV2({ templateId, packId, businessName: "متجر" }));
const toAMan = (lines: string[]) => lines.filter((line) => saidToHer(line) !== line);

describe("the abaya look's first day", () => {
    it.each(CONTENT_PACKS.map((pack) => pack.id))("speaks to a woman in a shop of %s", (pack) => {
        const lines = opened("t1_rail", pack);
        expect(lines.length).toBeGreaterThan(100);
        expect(toAMan(lines)).toEqual([]);
    });

    it("is its own: the other looks open with the words as they are written", () => {
        for (const look of ["t1_outfit", "t1_boxes", "t1_lapis", "t1_track"]) {
            expect(toAMan(opened(look, CONTENT_PACKS[0].id)).length, look).toBeGreaterThan(5);
        }
    });
});
