// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { stickerCodeFromScan } from "@scheniders/shared";
import { pieceStickersHtml, STICKERS_PER_RECEIPT } from "./piece-stickers";

const codes = Array.from({ length: STICKERS_PER_RECEIPT + 2 }, (_, i) => `K7M2QX94${"23456789ABCDEFGH"[i]}B`);
const print = (paper: "receipt" | "roll", shop = "عطور <الرافدين>") =>
    new DOMParser().parseFromString(pieceStickersHtml({ shop, storeUrl: "https://rafidain.usefermi.com", codes, paper }), "text/html");

describe("pieceStickersHtml", () => {
    it("puts twelve on a shipping label and starts a new one for the rest", () => {
        const sheets = [...print("receipt").querySelectorAll(".sheet")];
        expect(sheets.map((s) => s.querySelectorAll(".sticker").length)).toEqual([STICKERS_PER_RECEIPT, 2]);
    });

    it("prints one by one on a roll", () => {
        expect(print("roll").querySelectorAll(".sheet")).toHaveLength(codes.length);
    });

    it("gives every sticker its own link, which a scanner reads back as its code", () => {
        const stickers = [...print("receipt").querySelectorAll(".sticker")];
        expect(stickers.map((s) => stickerCodeFromScan(s.querySelector("svg")?.getAttribute("aria-label") ?? ""))).toEqual(codes);
        expect(stickers.map((s) => s.querySelector(".code")?.textContent)).toEqual(codes);
    });

    it("prints the shop's name as text", () => {
        expect(print("roll").querySelector(".shop")?.textContent).toBe("عطور <الرافدين>");
    });
});
