import { describe, expect, it } from "vitest";
import { GIVE_UP_MS, type PhotoTry } from "./edit-groups";
import type { PhotoLook } from "./looks";
import { afterSetDecision, mainOf, groupSets, priceOf, priceOfAll } from "./photo-sets";

const NOW = Date.parse("2026-12-25T09:00:00Z");
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
const row = (id: string, look: PhotoLook, over: Partial<PhotoTry> = {}): PhotoTry => ({
    id, product_id: "p1", source_url: "own.jpg", replaces_url: "own.jpg", background: "studio", status: "ready", result_url: `${id}.jpg`, failure: null,
    created_at: ago(1), finished_at: ago(0), kept_at: null, price_iqd: 0, look, words: null, side_url: null, set_id: "s1", in_set: true, season_ends: null, ...over,
});
const working = { status: "working", result_url: null, finished_at: null } as const;
const failed = { status: "failed", result_url: null, failure: "error" } as const;
const states = (...rows: PhotoTry[]) => groupSets(rows, NOW).map((set) => set.photos.map(({ id, state }) => `${id} ${state}`));

describe("photos made in one sitting", () => {
    it("come together in the order they were asked for, the latest sitting first", () => {
        const sets = groupSets([row("old", "oud", { set_id: "s0", created_at: ago(9) }), row("b", "side", { created_at: ago(1), ...working }), row("a", "clean", { created_at: ago(2), side_url: "back.jpg" }), row("alone", "clean", { set_id: null })], NOW);
        expect(sets.map(({ id }) => id)).toEqual(["s1", "s0"]);
        expect(sets[0]).toMatchObject({ productId: "p1", original: "own.jpg", side: "back.jpg", ready: 1, working: 1, photos: [{ id: "a" }, { id: "b", url: null }] });
    });

    it("show a failure until that look is asked for again, and give up what never came back", () => {
        expect(states(row("a", "side", { ...failed, created_at: ago(3) }), row("b", "oud"))).toEqual([["a failed", "b ready"]]);
        expect(states(row("a", "side", { ...failed, created_at: ago(3) }), row("b", "side", working))).toEqual([["b working"]]);
        // Two places in his own words are two different photos.
        expect(states(row("a", "words", { ...failed, words: "بحر", created_at: ago(3) }), row("b", "words", { words: "جبل" }))).toEqual([["a failed", "b ready"]]);
        expect(states(row("a", "side", { ...working, created_at: new Date(NOW - GIVE_UP_MS).toISOString() }))).toEqual([["a failed"]]);
    });

    it("are gone once decided, but for one that came back later", () => {
        const kept = row("a", "clean", { status: "kept", kept_at: ago(0), price_iqd: 100, created_at: ago(5) });
        expect(states(kept, row("b", "side", { status: "dismissed" }), row("c", "close", failed))).toEqual([]);
        expect(groupSets([kept, row("late", "auto")], NOW)[0]).toMatchObject({ worth: 100, used: ["clean"], ready: 1 });
    });
});

describe("what the ticked photos take", () => {
    const prices = { freeLeft: 0, packLeft: 0, feeIqd: 100, lookFeeIqd: 250, setFeeIqd: 500 };
    const four = (["clean", "auto", "side", "close"] as const).map((look) => ({ look, inSet: true }));
    const wallet = (iqd: number) => ({ free: 0, pack: 0, iqd });

    it("is each photo's fee, and never more than the set's for its four", () => {
        expect(priceOf([], prices)).toEqual(wallet(0));
        expect(priceOf(four.slice(0, 2), prices)).toEqual(wallet(350));
        expect(priceOf(four, prices)).toEqual(wallet(500));
        expect(priceOf([...four, { look: "oud", inSet: false }], prices)).toEqual(wallet(750));
        // A second try of the same look is one photo more, not one of the four.
        expect(priceOf([...four, { look: "side", inSet: true }], prices)).toEqual(wallet(750));
    });

    it("takes two free ones for a whole set, the dearest first", () => {
        expect(priceOf(four, { ...prices, freeLeft: 5 })).toEqual({ free: 2, pack: 0, iqd: 0 });
        expect(priceOf(four, { ...prices, freeLeft: 1 })).toEqual({ free: 1, pack: 0, iqd: 250 });
        expect(priceOf(four.slice(0, 2), { ...prices, freeLeft: 1 })).toEqual({ free: 1, pack: 0, iqd: 100 });
    });

    it("takes from a pack after the free ones, and never for a clean photo", () => {
        expect(priceOf(four, { ...prices, packLeft: 10 })).toEqual({ free: 0, pack: 2, iqd: 0 });
        expect(priceOf(four, { ...prices, freeLeft: 1, packLeft: 10 })).toEqual({ free: 1, pack: 1, iqd: 0 });
        expect(priceOf(four.slice(0, 2), { ...prices, packLeft: 10 })).toEqual({ free: 0, pack: 1, iqd: 100 });
        expect(priceOf([{ look: "oud", inSet: false }, { look: "gift", inSet: false }], { ...prices, packLeft: 1 })).toEqual({ free: 0, pack: 1, iqd: 250 });
    });

    it("counts what was used of this set before", () => {
        expect(priceOf([{ look: "auto", inSet: true }], prices, { worth: 350, used: ["clean", "side"] })).toEqual(wallet(150));
        expect(priceOf([{ look: "auto", inSet: true }], prices, { worth: 500, used: ["clean", "side", "close"] })).toEqual(wallet(0));
    });

    it("is nothing for our own shop", () => {
        expect(priceOf(four, { ...prices, freeLeft: 5, feeIqd: 0, lookFeeIqd: 0, setFeeIqd: 0 })).toEqual(wallet(0));
    });

    it("adds up over several sittings: the first takes the free places, the next what is left", () => {
        const one = [{ look: "clean", inSet: false }] as const;
        expect(priceOfAll([{ photos: one }, { photos: four }], { ...prices, freeLeft: 2 })).toEqual({ free: 2, pack: 0, iqd: 250 });
        expect(priceOfAll([{ photos: four, before: { worth: 250, used: ["auto"] } }], prices)).toEqual(wallet(500));
        expect(priceOfAll([], prices)).toEqual(wallet(0));
    });
});

describe("a set decided", () => {
    it("keeps the ticked, lets the rest go, and leaves what still runs and other sets alone", () => {
        const list = [row("a", "clean"), row("b", "side"), row("c", "close", working), row("d", "auto", failed), row("x", "oud", { set_id: "s2" })];
        const after = afterSetDecision(list, "s1", ["a"], ago(0));
        expect(after.map(({ status }) => status)).toEqual(["kept", "dismissed", "working", "dismissed", "ready"]);
        expect(after[0].kept_at).toBe(ago(0));
        expect(afterSetDecision(list, "s1", [], ago(0)).map(({ status }) => status)).toEqual(["dismissed", "dismissed", "working", "dismissed", "ready"]);
    });

    it("knows the clean one, which takes the place of the merchant's photo", () => {
        const list = [row("a", "clean"), row("b", "side")];
        expect(mainOf(list, ["a", "b"])?.id).toBe("a");
        expect(mainOf(list, ["b"])).toBeNull();
    });
});
