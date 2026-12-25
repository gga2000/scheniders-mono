import { describe, expect, it } from "vitest";
import { hexContrast } from "@scheniders/shared";
import { logoInks, logoLetter, logoLines, NAME_LOGOS } from "./name-logo";

describe("a logo from the shop's name", () => {
    it("takes the letter of the shop's own name, not of the kind of shop", () => {
        expect(logoLetter("أزياء نون")).toBe("ن");
        expect(logoLetter("العطور")).toBe("ع");
        expect(logoLetter("بيت العطور في الكوت")).toBe("ع");
        expect(logoLetter("Noon Fashion")).toBe("N");
        expect(logoLetter("  ")).toBe("");
        expect(logoLetter("★ لمسة ★")).toBe("ل");
    });

    it("breaks a long name where its two lines come out even", () => {
        expect(logoLines("نون")).toEqual(["نون"]);
        expect(logoLines("أزياء نون")).toEqual(["أزياء", "نون"]);
        expect(logoLines("بيت العطور في الكوت")).toEqual(["بيت العطور", "في الكوت"]);
    });

    it("stays readable whatever the shop's colours are", () => {
        const kits = [
            { primary: "#F5D90A", accent: "#ffffff", surface: "#ffffff", ink: "#F5F5F5" },
            { primary: "#000000", accent: "#000000", surface: "#000000", ink: "#000000" },
            { primary: "not a colour", accent: "", surface: "#fff", ink: "#111111" },
            undefined,
        ];
        for (const kit of kits) {
            const inks = logoInks(kit);
            for (const id of NAME_LOGOS) {
                expect(hexContrast(inks[id].ink, inks[id].ground)).toBeGreaterThanOrEqual(3);
                expect(hexContrast(inks[id].second, inks[id].ground)).toBeGreaterThanOrEqual(3);
            }
        }
    });
});
