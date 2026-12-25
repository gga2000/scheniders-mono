import { describe, expect, it } from "vitest";
import type { HelperCard } from "@/lib/helper/protocol";
import type { HelperCardState, HelperLine } from "@/store/use-helper-store";
import { moodOf } from "./mood";

const answer = (over: Partial<Extract<HelperLine, { from: "helper" }>>): HelperLine => ({ id: "a", from: "helper", text: "", cards: [], error: null, writing: false, ...over });
const page = { kind: "page", title: { ar: "الطلبات", en: "Orders" }, href: "/orders" } as const;
const change = (token: string): HelperCard => ({
    kind: "change",
    token,
    expiresAt: 0,
    change: { kind: "stock", productId: "p", variantId: null, name: "عود ملكي", from: 3, to: 13, held: 0, reason: "received" },
});

describe("the mood on Bimo's face", () => {
    it.each([
        ["nothing asked yet", undefined, "idle"],
        ["a question that has no answer line yet", { id: "q", from: "me", text: "شلون الشغل؟" }, "idle"],
        ["no word of the answer yet", answer({ writing: true, text: "\n" }), "think"],
        ["words coming", answer({ writing: true, text: "عندك" }), "read"],
        ["a card before any word", answer({ writing: true, cards: [page] }), "read"],
        ["answered", answer({ text: "عندك 3", nothing: false }), "done"],
        ["looked and found nothing", answer({ text: "ما لكيت", nothing: true }), "sorry"],
        ["no answer came", answer({ error: "failed" }), "sorry"],
        ["stopped half way by the person", answer({ text: "عندك" }), "idle"],
    ] as [string, HelperLine | undefined, string][])("%s", (_, last, mood) => {
        expect(moodOf(last, false, {})).toBe(mood);
    });

    it.each([
        ["waits for the tap", {}, "idle"],
        ["made", { a: { step: "done", undo: null } }, "done"],
        ["one of two made", { b: { step: "done", undo: "u" } }, "done"],
        ["refused by the shop", { a: { step: "refused", error: "failed" } }, "sorry"],
        ["not wanted", { a: { step: "skipped" } }, "idle"],
        ["taken back", { a: { step: "undone" } }, "idle"],
    ] as [string, Record<string, HelperCardState>, string][])("a change he prepared: %s", (_, states, mood) => {
        expect(moodOf(answer({ text: "جهزتلك التعديل", nothing: false, cards: [change("a"), change("b")] }), false, states)).toBe(mood);
    });

    it("listens while the mic is open, but finishes an answer first", () => {
        expect(moodOf(undefined, true, {})).toBe("listen");
        expect(moodOf(answer({ text: "عندك 3", nothing: false }), true, {})).toBe("listen");
        expect(moodOf(answer({ writing: true }), true, {})).toBe("think");
    });
});
