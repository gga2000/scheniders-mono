import { describe, expect, it } from "vitest";
import { geminiRefusalCode, readGeminiRefusal } from "./gemini-refusal";

const json = (body: unknown, status: number) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("readGeminiRefusal", () => {
    it("reads the budget's code from a refused answer", async () => {
        expect(await readGeminiRefusal(json({ success: false, code: "gemini_platform_day" }, 503))).toBe("gemini_platform_day");
        expect(await readGeminiRefusal(json({ success: false, code: "gemini_store_day" }, 429))).toBe("gemini_store_day");
    });

    it("is null for a success, another refusal, or an answer that is not JSON", async () => {
        expect(await readGeminiRefusal(json({ success: true, code: "gemini_store_day" }, 200))).toBeNull();
        expect(await readGeminiRefusal(json({ error: "Too many requests" }, 429))).toBeNull();
        expect(await readGeminiRefusal(new Response("<html>", { status: 504 }))).toBeNull();
    });
});

describe("geminiRefusalCode", () => {
    it("knows only the budget's codes", () => {
        expect(geminiRefusalCode({ code: "gemini_budget_unreadable" })).toBe("gemini_budget_unreadable");
        expect(geminiRefusalCode({ code: "billing_locked" })).toBeNull();
        expect(geminiRefusalCode(null)).toBeNull();
    });
});
