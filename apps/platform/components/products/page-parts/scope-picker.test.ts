import { describe, expect, it } from "vitest";
import { scopeTicked, tapScope, type Scope } from "./scope-picker";

const cats = [
    { id: "bags", name: "Bags" },
    { id: "perfume", name: "Perfume" },
    { id: "watches", name: "Watches" },
];
const all: Scope = { ids: null, hidden: [] };

describe("«يطلع لـ» taps", () => {
    it("on «all products», ticking a category off takes the part off it alone, and back on again", () => {
        const off = tapScope(all, "bags", cats);
        expect(off).toEqual({ ids: null, hidden: ["bags"] });
        expect(tapScope(off as Scope, "bags", cats)).toEqual(all);
        expect(scopeTicked(off as Scope, "perfume", false)).toBe(true);
        expect(scopeTicked(off as Scope, "bags", false)).toBe(false);
    });

    it("a spec field (no taken-off list) turns «all» less one into a list of the others", () => {
        expect(tapScope(all, "bags", cats, { canHide: false })).toEqual({ ids: ["perfume", "watches"], hidden: [] });
    });

    it("ticking «all products» off asks for categories, and the first one ticked is the only one", () => {
        expect(tapScope(all, "all", cats)).toBe("pick");
        expect(tapScope(all, "perfume", cats, { picking: true })).toEqual({ ids: ["perfume"], hidden: [] });
        expect(scopeTicked(all, "all", true)).toBe(false);
    });

    it("refuses to take the part off its last category", () => {
        expect(tapScope({ ids: ["bags"], hidden: [] }, "bags", cats)).toBe("refused");
        expect(tapScope({ ids: null, hidden: ["bags", "perfume"] }, "watches", cats)).toBe("refused");
    });

    it("adds a category to a list in the shop's category order", () => {
        expect(tapScope({ ids: ["watches"], hidden: [] }, "bags", cats)).toEqual({ ids: ["bags", "watches"], hidden: [] });
    });
});
