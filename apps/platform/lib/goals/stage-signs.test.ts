import { describe, expect, it } from "vitest";
import { signSize, signWords } from "./stage-signs";

describe("signWords", () => {
    it("keeps a name that fits, whole", () => {
        expect(signWords("  عطور شنايدر ")).toBe("عطور شنايدر");
        expect(signWords("Scheniders")).toBe("Scheniders");
    });

    it("leaves out the last words of a long one, never half a word", () => {
        expect(signWords("متجر الياسمين للعطور والهدايا")).toBe("متجر الياسمين");
        expect(signWords("AlBaghdadiyahPerfumes")).toBe("AlBaghdadiyahPerfumes");
    });

    it("does not end on a word that only joins", () => {
        expect(signWords("عطور و هدايا الياسمين")).toBe("عطور و هدايا");
        expect(signWords("العطور الشرقية و الهدايا")).toBe("العطور الشرقية");
        expect(signWords("Oud & Amber House")).toBe("Oud & Amber");
        expect(signWords("Nour Perfumes & Gifts")).toBe("Nour Perfumes");
    });

    it("has nothing to write for a shop without a name", () => {
        expect(signWords("")).toBe("");
    });
});

describe("signSize", () => {
    it("fills a sign with a short name by its height, and makes a long one smaller", () => {
        const short = signSize(4, "نور");
        const long = signSize(4, "AlBaghdadiyahPerfumes");
        expect(short.size).toBeCloseTo(44 * 0.72);
        expect(long.size).toBeLessThan(short.size);
        expect(long.size * 0.66 * "AlBaghdadiyahPerfumes".length).toBeLessThanOrEqual(188);
    });

    it("writes in the middle of each stage's own sign", () => {
        const middles = [1, 2, 3, 4, 5, 6, 7].map((stage) => signSize(stage, "نور").x);
        expect(middles).toEqual([130, 130, 130, 130, 130, 130, 130]);
    });
});
