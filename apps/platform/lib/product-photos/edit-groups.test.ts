import { describe, expect, it } from "vitest";
import { afterDecision, costOf, GIVE_UP_MS, groupTries, monthStart, nextGiveUp, photoTiles, type PhotoTry } from "./edit-groups";
import { toShelfProduct } from "./shelf";

const NOW = Date.parse("2026-12-25T09:00:00Z");
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
const row = (id: string, over: Partial<PhotoTry> = {}): PhotoTry => ({
    id, product_id: "p1", source_url: "own.jpg", replaces_url: "own.jpg", background: "studio", status: "working", result_url: null, failure: null,
    created_at: ago(1), finished_at: null, kept_at: null, price_iqd: 0,
    look: "clean", words: null, side_url: null, set_id: null, in_set: false, season_ends: null, ...over,
});
const ready = (id: string, over: Partial<PhotoTry> = {}) => row(id, { status: "ready", result_url: `${id}.png`, finished_at: ago(0), ...over });
const failed = (id: string, over: Partial<PhotoTry> = {}) => row(id, { status: "failed", failure: "error", finished_at: ago(0), ...over });
const groups = (...rows: PhotoTry[]) => groupTries(rows, NOW, 3);

describe("tries of one photo", () => {
    it("come together, oldest first, with the tries that are left", () => {
        const [group, ...others] = groups(ready("b", { created_at: ago(2) }), row("other", { source_url: "strip.jpg" }), ready("a", { created_at: ago(5), finished_at: ago(4) }));
        expect(group).toMatchObject({ state: "ready", working: false, failure: null, triesLeft: 1 });
        expect(group.ready.map((r) => r.id)).toEqual(["a", "b"]);
        expect(others.map((g) => [g.original, g.state])).toEqual([["strip.jpg", "working"]]);
    });

    it("stay a choice while another one is being made, and after that one failed", () => {
        expect(groups(ready("a", { created_at: ago(5) }), row("b"))[0]).toMatchObject({ state: "ready", working: true, failure: null, triesLeft: 1 });
        expect(groups(ready("a", { created_at: ago(5) }), failed("b", { failure: "refused" }))[0]).toMatchObject({ state: "ready", working: false, failure: "refused", triesLeft: 2 });
    });

    it("show a failure only while nothing came after it", () => {
        expect(groups(failed("a"))[0]).toMatchObject({ state: "failed", failure: "error", triesLeft: 3 });
        expect(groups(failed("a", { created_at: ago(5) }), row("b"))[0]).toMatchObject({ state: "working", failure: null });
        expect(groups(failed("a", { created_at: ago(5) }), ready("b"))[0].failure).toBeNull();
        expect(groups(failed("a", { created_at: ago(5) }), ready("b", { status: "kept", kept_at: ago(0) }))).toEqual([]);
        expect(groups(ready("a", { status: "dismissed" }))).toEqual([]);
    });

    it("give up a try that has not come back in four minutes", () => {
        const late = row("a", { created_at: new Date(NOW - GIVE_UP_MS).toISOString() });
        expect(groups(late)[0]).toMatchObject({ state: "failed", failure: "error" });
        expect(nextGiveUp([late], NOW)).toBeNull();
        expect(nextGiveUp([late, row("b", { created_at: ago(3) }), row("c")], NOW)).toBe(NOW + 60_000);
        // The phone's clock may run behind the server's.
        expect(groups(row("a", { created_at: ago(-5) }))[0].state).toBe("working");
    });

    it("count anew once one was used, and each month", () => {
        const used = ready("a", { status: "kept", created_at: ago(60), kept_at: ago(30) });
        const [again] = groups(used, ready("b", { status: "dismissed", created_at: ago(50) }), ready("c"));
        expect(again).toMatchObject({ triesLeft: 2, original: "own.jpg", replaces: "a.png" });
        expect(monthStart(NOW).toISOString()).toBe("2026-11-30T21:00:00.000Z");
        const lastMonth = ready("old", { created_at: "2026-11-30T20:00:00Z", finished_at: "2026-11-30T20:01:00Z" });
        expect(groups(lastMonth, ready("new", { created_at: "2026-11-30T21:30:00Z" }))[0].triesLeft).toBe(2);
    });

    it("are in line by when there was something to decide, so a new one never pushes in front", () => {
        const slow = ready("slow", { product_id: "p2", created_at: ago(3), finished_at: ago(1) });
        const quick = ready("quick", { product_id: "p3", created_at: ago(2), finished_at: ago(1.5) });
        expect(groups(slow, quick).map((g) => g.productId)).toEqual(["p3", "p2"]);
    });
});

describe("photos of a set", () => {
    it("are no tries of the photo to choose from here, but a clean one that was used counts", () => {
        expect(groups(ready("a", { set_id: "s", in_set: true, season_ends: null }), ready("b", { set_id: "s", look: "oud" }))).toEqual([]);
        const used = ready("a", { set_id: "s", status: "kept", created_at: ago(60), kept_at: ago(30) });
        expect(groups(used, ready("c"))[0]).toMatchObject({ replaces: "a.png" });
    });

    it("are left alone when a photo made alone is decided", () => {
        const list = [ready("alone"), ready("one", { set_id: "s" }), ready("beside", { set_id: "s", look: "oud", status: "kept", kept_at: ago(3) })];
        expect(afterDecision(list, "alone", "keep", ago(0)).map((r) => r.status)).toEqual(["kept", "ready", "kept"]);
    });
});

describe("a decision", () => {
    const list = [ready("a"), ready("b"), failed("c"), ready("elsewhere", { source_url: "strip.jpg" }), row("running")];
    const statuses = (rows: PhotoTry[]) => rows.map((r) => r.status);

    it("closes the photo's other tries and leaves other photos and a running try alone", () => {
        const kept = afterDecision(list, "b", "keep", ago(0));
        expect(statuses(kept)).toEqual(["dismissed", "kept", "dismissed", "ready", "working"]);
        expect(kept[1].kept_at).toBe(ago(0));
        expect(statuses(afterDecision(list, "a", "dismiss", ago(0)))).toEqual(["dismissed", "dismissed", "dismissed", "ready", "working"]);
        expect(afterDecision(list, "unknown", "keep", ago(0))).toEqual(list);
    });

    it("takes the professional one used until now off, only when a new one takes its place", () => {
        const again = [ready("u", { status: "kept", created_at: ago(9), kept_at: ago(8) }), ready("a", { replaces_url: "u.png" })];
        expect(statuses(afterDecision(again, "a", "keep", ago(0)))).toEqual(["restored", "kept"]);
        expect(statuses(afterDecision(again, "a", "dismiss", ago(0)))).toEqual(["kept", "dismissed"]);
    });
});

describe("the photos to choose from", () => {
    const product = (id: string, image: string | null) =>
        toShelfProduct({ id, name: id, short_name: null, sku: null, barcode: null, image_url: image, gallery_urls: [], price: 0, box_slots: null, product_images: [], product_variants: [] });

    it("are the merchant's own main photos, and apart from them the professional ones in use", () => {
        const products = [product("p1", "own.jpg"), product("p2", "pro.png"), product("p3", null), product("p4", "four.jpg")];
        const used = ready("u", { product_id: "p2", source_url: "two.jpg", result_url: "pro.png", status: "kept" });
        const inStrip = ready("s", { product_id: "p4", source_url: "side.jpg", result_url: "side.png", status: "kept" });
        const { own, done } = photoTiles(products, groups(row("a"), failed("f", { product_id: "p4", source_url: "four.jpg", replaces_url: "four.jpg" })), [used, inStrip, { ...used, product_id: "archived" }]);
        expect(own.map((t) => [t.product.id, t.state])).toEqual([["p1", "working"], ["p4", null]]);
        expect(done.map((t) => [t.product.id, t.photo, t.from?.id])).toEqual([["p2", "pro.png", "u"], ["p4", "side.png", "s"]]);
    });

    it("say that a professional one is being made again on another background", () => {
        const used = ready("u", { result_url: "pro.png", status: "kept", created_at: ago(9), kept_at: ago(8) });
        const { own, done } = photoTiles([product("p1", "pro.png")], groups(used, ready("again", { replaces_url: "pro.png" })), [used]);
        expect(own).toEqual([]);
        expect(done.map((t) => t.state)).toEqual(["ready"]);
    });
});

describe("what it can cost", () => {
    const offer = { freeLeft: 5, feeIqd: 100 };
    it("is nothing while free photos are left, then the fee for each one", () => {
        expect(costOf(5, offer)).toEqual({ free: 5, paid: 0, most: 0 });
        expect(costOf(12, offer)).toEqual({ free: 5, paid: 7, most: 700 });
        expect(costOf(1, { ...offer, freeLeft: 0 })).toEqual({ free: 0, paid: 1, most: 100 });
    });

    it("leaves the free ones to the photos that already wait for a choice", () => {
        expect(costOf(3, offer, 4)).toEqual({ free: 1, paid: 2, most: 200 });
        expect(costOf(3, offer, 9)).toEqual({ free: 0, paid: 3, most: 300 });
    });
});
