import { describe, expect, it } from "vitest";
import { markMatches } from "./search-highlight";

const hits = (text: string, query: string) => markMatches(text, query).filter((p) => p.hit).map((p) => p.text);

describe("the letters the search found", () => {
    it("are marked whatever way the word is written", () => {
        expect(hits("أحمد علي", "احمد")).toEqual(["أحمد"]);
        expect(hits("عِطْر فاخر", "عطر")).toEqual(["عِطْر"]);
        expect(hits("Ahmed Ali", "ali ah")).toEqual(["Ah", "Ali"]);
    });

    it("are found in a phone shown in groups, also typed with the country code or Arabic digits", () => {
        expect(hits("0770 111 2222", "1112")).toEqual(["111 2"]);
        expect(hits("0770 111 2222", "+9647701112222")).toEqual(["770 111 2222"]);
        expect(hits("0770 111 2222", "٠٧٧٠")).toEqual(["0770"]);
    });

    it("never change the text itself", () => {
        for (const [text, query] of [["أحمد", "حم"], ["Oud", "zzz"], ["", "a"], ["ﻷحمد", "احمد"]]) {
            expect(markMatches(text, query).map((p) => p.text).join("")).toBe(text);
        }
    });
});
