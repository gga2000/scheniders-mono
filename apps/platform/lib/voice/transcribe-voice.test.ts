import { describe, it, expect } from "vitest";
import { typedText } from "./transcribe-voice";

describe("typedText", () => {
    it("trims what Gemini wrote", () => {
        expect(typedText("  قرب جامع الأورفلي \n")).toBe("قرب جامع الأورفلي");
    });

    it("drops quotes wrapped around the whole reply", () => {
        expect(typedText("«قطعتين لون أسود»")).toBe("قطعتين لون أسود");
        expect(typedText('"Size large"')).toBe("Size large");
    });

    it("is empty when nothing was said", () => {
        expect(typedText("   ")).toBe("");
    });

    it("never puts more than 2,000 characters in a box", () => {
        expect(typedText("a".repeat(5_000))).toHaveLength(2_000);
    });
});
