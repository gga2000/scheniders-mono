import { describe, expect, it } from "vitest";
import { groupTries, type PhotoTry } from "./edit-groups";
import { nextSteps, nextToChoose, openedAs, toChoose } from "./next-steps";
import { groupSets } from "./photo-sets";
import type { ShelfProduct } from "./shelf";

const NOW = Date.parse("2026-12-25T09:00:00Z");
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
const row = (id: string, product: string, over: Partial<PhotoTry> = {}): PhotoTry => ({
    id, product_id: product, source_url: `${product}.jpg`, replaces_url: `${product}.jpg`, background: "studio", status: "ready", result_url: `${id}.jpg`, failure: null,
    created_at: ago(2), finished_at: ago(1), kept_at: null, price_iqd: 0, look: "clean", words: null, side_url: null, set_id: null, in_set: false, season_ends: null, ...over,
});
const working = { status: "working", result_url: null, finished_at: null } as const;
const failed = { status: "failed", result_url: null, failure: "error" } as const;
const made = (...rows: PhotoTry[]) => ({ groups: groupTries(rows, NOW, 3), sets: groupSets(rows, NOW) });
const product = (id: string, imageUrl: string | null = `${id}.jpg`): ShelfProduct => ({ id, name: id, imageUrl, barcode: null, sizeBarcodes: [], hasSizes: false, isBox: false, price: 0, photos: imageUrl ? 1 : 0, searchText: id });
const nothing = made();

describe("the next step of each product", () => {
    it("puts what waits for the merchant first, then what has no photo", () => {
        const products = ["own", "making", "lost", "ready"].map((id) => product(id));
        const steps = nextSteps([...products, product("bare", null), product("pro")], made(row("a", "making", working), row("b", "lost", failed), row("c", "ready", { set_id: "s1" })), [row("k", "pro", { status: "kept" })], () => 0);
        expect(steps.map(({ product: { id }, step }) => `${id} ${step}`)).toEqual(["ready choose", "lost failed", "making working", "bare shoot", "own make", "pro done"]);
    });

    it("puts the best seller before the others with the same step, and keeps their order otherwise", () => {
        const steps = nextSteps(["a", "b", "c"].map((id) => product(id)), nothing, [], (id) => (id === "c" ? 9 : 0));
        expect(steps.map(({ product: { id } }) => id)).toEqual(["c", "a", "b"]);
    });

    it("is to choose when one photo is ready and another is still being made", () => {
        const both = made(row("a", "p", working), row("b", "p", { set_id: "s1" }));
        expect(nextSteps([product("p")], both, [], () => 0)[0].step).toBe("choose");
        expect(openedAs("p", both)).toBe("set");
        expect(openedAs("p", made(row("a", "p"), row("b", "p", { set_id: "s1", ...working })))).toBe("one");
        expect(openedAs("other", both)).toBeNull();
    });
});

describe("the line of finished photos", () => {
    const line = toChoose(made(row("late", "p2", { finished_at: ago(0) }), row("s", "p1", { set_id: "s1", created_at: ago(5) }), row("making", "p3", working)));

    it("holds single ones and sets, the first to come back first", () => {
        expect(line.map(({ kind, productId, url }) => `${kind} ${productId} ${url}`)).toEqual(["set p1 s.jpg", "one p2 late.jpg"]);
    });

    it("goes on after the one being decided, and round to the front", () => {
        expect(nextToChoose(line, "s1")?.productId).toBe("p2");
        expect(nextToChoose(line, line[1].key)?.productId).toBe("p1");
        expect(nextToChoose(line.slice(0, 1), "s1")).toBeNull();
        // One still being made is not in the line: the first of it is next.
        expect(nextToChoose(line, "gone")?.productId).toBe("p1");
    });
});
