import { describe, expect, it } from "vitest";
import { searchTokens } from "@scheniders/shared";
import { matchRange } from "./search-highlight";

const marked = (text: string, query: string) => {
    const range = matchRange(text, searchTokens(query));
    return range ? text.slice(range[0], range[1]) : null;
};

describe("matchRange", () => {
    it("finds a word as it is written", () => {
        expect(marked("عطر انفوي بلو", "انفوي")).toBe("انفوي");
    });

    it("finds it when the search spells the letters another way", () => {
        expect(marked("عطر انفوي بلو", "انفوى")).toBe("انفوي");
        expect(marked("أحمد العطرية", "احمد")).toBe("أحمد");
        expect(marked("أحمد العطرية", "العطريه")).toBe("العطرية");
    });

    it("keeps the diacritics of the written word inside the mark", () => {
        expect(marked("عِطْر فاخر", "عطر")).toBe("عِطْر");
    });

    it("finds Latin text whatever its case, and a code", () => {
        expect(marked("Fusion Orange", "fus")).toBe("Fus");
        expect(marked("SKU-204", "204")).toBe("204");
    });

    it("marks the first searched word that is there", () => {
        expect(marked("عطر فولاريس", "كود فولاريس")).toBe("فولاريس");
    });

    it("says null when the name does not hold the search (a match on the code)", () => {
        expect(matchRange("عطر انفوي", searchTokens("ENV-01"))).toBeNull();
        expect(matchRange("عطر انفوي", [])).toBeNull();
    });
});
