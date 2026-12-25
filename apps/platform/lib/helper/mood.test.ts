import { describe, expect, it } from "vitest";
import type { HelperCard } from "@/lib/helper/protocol";
import { useHelperStore, type HelperCardState, type HelperLine } from "@/store/use-helper-store";
import { moodOf } from "./mood";

const asks = (text: string): HelperLine => ({ id: "q", from: "me", text });
const answer = (over: Partial<Extract<HelperLine, { from: "helper" }>>): HelperLine => ({ id: "a", from: "helper", text: "", cards: [], error: null, writing: false, ...over });
const page: HelperCard = { kind: "page", title: { ar: "الطلبات", en: "Orders" }, href: "/orders" };
const change = (token: string): HelperCard => ({
    kind: "change",
    token,
    expiresAt: 0,
    change: { kind: "stock", productId: "p", variantId: null, name: "عود ملكي", from: 3, to: 13, held: 0, reason: "received" },
});
const price = (from: number, to: number): HelperCard => ({
    kind: "change",
    token: "price",
    expiresAt: 0,
    change: { kind: "price", productId: "p", variantId: null, name: "عود ملكي", from, to, website: null, ownSizes: 0, followedProduct: false },
});
const numbers = (now: [orders: number, revenue?: number], then: [orders: number, revenue?: number]): HelperCard => {
    const side = ([orders, revenue]: [number, number?]) => ({ orders, delivered: 0, rejected: 0, rate: null, ...(revenue === undefined ? {} : { revenue }) });
    const day = { from: "2026-12-25", to: "2026-12-25" };
    return { kind: "numbers", period: day, before: day, untilNow: true, now: side(now), then: side(then) };
};

describe("the mood on Bimo's face", () => {
    it.each([
        ["nothing asked yet", undefined, "idle"],
        ["a question that has no answer line yet", asks("شلون الشغل؟"), "idle"],
        ["no word of the answer yet", answer({ writing: true, text: "\n" }), "think"],
        ["looking something up", answer({ writing: true, doing: "search" }), "search"],
        ["looking up more after his first words", answer({ writing: true, text: "لحظة", doing: "stock" }), "stock"],
        ["words coming", answer({ writing: true, text: "عندك", doing: null }), "read"],
        ["a card before any word", answer({ writing: true, cards: [page] }), "read"],
        ["answered", answer({ text: "عندك 3", nothing: false }), "done"],
        ["looked and found nothing", answer({ text: "ما لكيت", nothing: true }), "sorry"],
        ["no answer came", answer({ error: "failed" }), "sorry"],
        ["stopped half way by the person", answer({ text: "عندك" }), "idle"],
        ["stopped while a change was being prepared", answer({ cards: [change("a")] }), "idle"],
    ] as [string, HelperLine | undefined, string][])("%s", (_, last, mood) => {
        expect(moodOf(last ? [last] : [], false, {})).toBe(mood);
    });

    it.each([
        ["هلا بيمو", "wave"],
        ["السلام عليكم", "wave"],
        ["Hello!", "wave"],
        ["هلا، شلون شغل اليوم؟", "wave"],
        ["شكراً", "love"],
        ["عاشت ايدك، مشكور!", "love"],
        ["thanks Bimo", "love"],
        ["شلون أغيّر كلمة شكرا اللي تطلع بالوصل؟", "think"],
        ["شلون شغل اليوم؟", "think"],
        ["؟", "think"],
    ])("to «%s» he answers with %s while his words are on their way", (question, mood) => {
        expect(moodOf([asks(question), answer({ writing: true })], false, {})).toBe(mood);
        // As soon as he works, that is what he shows.
        expect(moodOf([asks(question), answer({ writing: true, doing: "count" })], false, {})).toBe("count");
    });

    it.each([
        ["many more orders and more money", numbers([12, 300_000], [8, 200_000]), "proud"],
        ["many more orders, for someone who may not see money", numbers([12], [8]), "proud"],
        ["many more orders, less money", numbers([12, 100_000], [8, 200_000]), "done"],
        ["about as many orders", numbers([84, 300_000], [80, 200_000]), "done"],
        ["fewer orders", numbers([5, 300_000], [8, 200_000]), "done"],
        ["nothing to compare with", numbers([12, 300_000], [0, 0]), "done"],
    ] as [string, HelperCard, string][])("%s", (_, card, mood) => {
        expect(moodOf([answer({ text: "عندك", nothing: false, cards: [card] })], false, {})).toBe(mood);
    });

    it.each([
        ["waits for the tap", {}, "wait"],
        ["made", { a: { step: "done", undo: null } }, "made"],
        ["one refused before, one made now", { b: { step: "refused", error: "failed" }, a: { step: "done", undo: "u" } }, "made"],
        ["one made before, one refused now", { a: { step: "done", undo: "u" }, b: { step: "refused", error: "failed" } }, "refused"],
        ["one not wanted, one still waits", { a: { step: "skipped" } }, "wait"],
        ["none wanted", { a: { step: "skipped" }, b: { step: "skipped" } }, "nod"],
        ["taken back", { b: { step: "skipped" }, a: { step: "undone" } }, "nod"],
        ["only a card of an earlier answer was tapped", { old: { step: "done", undo: null } }, "wait"],
    ] as [string, Record<string, HelperCardState>, string][])("a change he prepared: %s", (_, states, mood) => {
        expect(moodOf([answer({ text: "جهزتلك التعديل", nothing: false, cards: [change("a"), change("b")] })], false, states)).toBe(mood);
    });

    it("looks at a price that moves far with one eye narrow", () => {
        expect(moodOf([answer({ nothing: false, cards: [price(30_000, 3_000)] })], false, {})).toBe("wary");
        expect(moodOf([answer({ nothing: false, cards: [price(30_000, 28_000)] })], false, {})).toBe("wait");
    });

    it("knows which card the person answered last", () => {
        const { setCardState } = useHelperStore.getState();
        setCardState("a", { step: "done", undo: "u" });
        setCardState("b", { step: "done", undo: null });
        setCardState("a", { step: "undone" });
        expect(Object.keys(useHelperStore.getState().cardStates)).toEqual(["b", "a"]);
    });

    it("listens while the mic is open, but finishes an answer first", () => {
        expect(moodOf([], true, {})).toBe("listen");
        expect(moodOf([answer({ text: "عندك 3", nothing: false })], true, {})).toBe("listen");
        expect(moodOf([answer({ writing: true })], true, {})).toBe("think");
    });
});
