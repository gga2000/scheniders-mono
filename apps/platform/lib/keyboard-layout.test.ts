import { describe, expect, it } from "vitest";
import { likelyMeant, otherLayout } from "./keyboard-layout";

describe("text typed on the other keyboard language", () => {
    it("is read back key by key, both ways", () => {
        expect(otherLayout("hg'gfhj")).toBe("الطلبات");
        expect(otherLayout("hpl]")).toBe("احمد");
        expect(otherLayout("اثممخ")).toBe("hello");
        expect(otherLayout("لاخء")).toBe("box");
    });

    it("leaves digits and mixed text alone", () => {
        for (const text of ["0770 111", "", "ahmed احمد"]) expect(otherLayout(text)).toBeNull();
    });

    it("is suggested only when the text looks mistyped, never for a plain name nobody has", () => {
        expect(likelyMeant("hpl]")).toBe("احمد");
        expect(likelyMeant(";vhv")).toBe("كرار");
        expect(likelyMeant("هحاخىث")).toBe("iphone");
        for (const name of ["kareem", "Ali", "zainab", "احمد", "زينب", "فاطمة", "ليلى", "0770"]) expect(likelyMeant(name), name).toBeNull();
    });
});
