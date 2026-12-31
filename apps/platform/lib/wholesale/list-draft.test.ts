import { describe, expect, it } from "vitest";
import { doubtOf, draftOfAsk, draftOfMove, dropOddPrices, emptyDraft, fitShelf, goodsWithHeld, likeLastTime, linesToSave, setHand, setPieces, viewList, type ListDraft, type ListFor } from "./list-draft";
import type { Move } from "./schemas";
import { aGood as good, aMove, SETTINGS } from "./test-rows";

const on = (over: Partial<ListFor> = {}): ListFor => ({ goods: [good("a"), good("b", { cost: null })], settings: SETTINGS, level: "small", specials: [], held: {}, ...over });
const start = emptyDraft("driver");
const take = (qty: Record<string, number>, over: Partial<ListDraft> = {}): ListDraft => ({ ...start, qty, ...over });
const row = (draft: ListDraft, of: ListFor, key = "a") => {
    const found = viewList(draft, of).rows.find((r) => r.key === key);
    if (!found) throw new Error(`no row ${key}`);
    return found;
};
const move = (lines: { id: string; qty: number; price: number }[], over: Partial<Move> = {}): Move => aMove({
    stage: "done", carrier: "garage", list_no: 1, lines: lines.map((l) => ({ product_id: l.id, variant_id: null, name: l.id, qty: l.qty, price: l.price, image: null, source_id: null })), ...over,
});

describe("the price of a row", () => {
    it("gets cheaper from three dozens, and says so one dozen before", () => {
        expect(row(take({ a: 23 }), on())).toMatchObject({ price: 20_000, nearBulk: null, bulkFrom: null });
        expect(row(take({ a: 24 }), on())).toMatchObject({ price: 20_000, nearBulk: 500 });
        expect(row(take({ a: 36 }), on())).toMatchObject({ price: 19_500, nearBulk: null, bulkFrom: 20_000 });
        // The shelf has no third dozen: nothing is promised.
        expect(row(take({ a: 24 }), on({ goods: [good("a", { free: 30 })] })).nearBulk).toBeNull();
    });

    it("keeps a price agreed with the shop whatever the quantity, until it is taken back", () => {
        const of = on({ specials: [{ product_id: "a", variant_id: null, price: 17_000 }] });
        expect(row(take({ a: 48 }), of)).toMatchObject({ price: 17_000, own: true, bulkFrom: null });
        const back = setHand(take({ a: 12 }), row(take({ a: 12 }), of), 20_000);
        expect(row(back, of)).toMatchObject({ price: 20_000, own: false });
        expect(linesToSave(back, viewList(back, of), of)).toMatchObject([{ price: 20_000, keep: "clear" }]);
    });

    it("keeps a price written by hand for this shop, and forgets it when the usual one is written back", () => {
        const hand = setHand(take({ a: 12 }), row(take({ a: 12 }), on()), 18_000);
        expect(row(hand, on())).toMatchObject({ price: 18_000, own: true });
        expect(linesToSave(hand, viewList(hand, on()), on())).toMatchObject([{ price: 18_000, keep: "set" }]);
        const usual = setHand(hand, row(hand, on()), 20_000);
        expect(linesToSave(usual, viewList(usual, on()), on())).toMatchObject([{ price: 20_000, keep: null }]);
    });

    it("tells what is left on the shelf, and when the online store's share is touched", () => {
        const of = on({ goods: [good("a", { free: 20, keep_online: 10 })] });
        expect(row(take({ a: 10 }), of)).toMatchObject({ left: 10, eatsOnline: false });
        expect(row(take({ a: 11 }), of)).toMatchObject({ left: 9, eatsOnline: true });
        expect(setPieces(start, row(start, of), 50).qty).toEqual({ a: 20 });
        expect(setPieces(take({ a: 5 }), row(start, of), 0).qty).toEqual({});
    });
});

describe("the whole list", () => {
    it("adds up, takes the discount off, and pays half in round notes", () => {
        const view = viewList(take({ a: 12, b: 1 }, { off: 9_000, pay: { mode: "half" } }), on());
        expect(view).toMatchObject({ pieces: 13, gross: 260_000, off: 9_000, total: 251_000, pay: 125_500, earn: 12 * 8000 - 9_000, noCost: 1 });
        expect(viewList(take({ a: 12 }, { pay: { mode: "all" } }), on()).pay).toBe(240_000);
    });

    it("never lets a discount take a list under zero", () => {
        expect(viewList(take({ a: 1 }, { off: 90_000 }), on())).toMatchObject({ off: 20_000, total: 0 });
    });
});

describe("a saved list opened again", () => {
    const saved = move([{ id: "a", qty: 12, price: 18_000 }, { id: "a", qty: 6, price: 18_000 }], { off: 5_000 });

    it("holds its prices until today's are asked for", () => {
        const draft = draftOfMove(saved, 14);
        expect(draft).toMatchObject({ qty: { a: 18 }, off: 5_000, dueDays: 14, carrier: "garage" });
        const of = on({ held: { a: 18 } });
        expect(viewList(draft, of)).toMatchObject({ gross: 324_000, hasOldPrices: true });
        expect(viewList({ ...draft, kept: {} }, of)).toMatchObject({ gross: 360_000, hasOldPrices: false });
        expect(linesToSave(draft, viewList(draft, of), of)).toMatchObject([{ price: 18_000, keep: null }]);
    });

    it("can take its own pieces again when the shelf is empty", () => {
        const of = on({ goods: [good("a", { free: 0 })], held: { a: 18 } });
        expect(row(draftOfMove(saved, 0), of)).toMatchObject({ most: 18, left: 0 });
    });

    it("keeps a good that was put away since", () => {
        const goods = goodsWithHeld([good("b")], saved.lines);
        expect(goods.map((g) => g.product_id)).toEqual(["a", "b"]);
        expect(goods[0]).toMatchObject({ price: 18_000, free: 0, cost: null });
        expect(goodsWithHeld([good("a")], saved.lines)).toHaveLength(1);
    });
});

describe("the same as last time", () => {
    it("takes what the shelf has, and says what is missing", () => {
        const last = move([{ id: "a", qty: 24, price: 1 }, { id: "b", qty: 12, price: 1 }, { id: "gone", qty: 6, price: 1 }]);
        const of = on({ goods: [good("a", { free: 10, short_name: "ويفر" }), good("b")] });
        const { draft, missing } = fitShelf(likeLastTime(start, last), of, last.lines);
        expect(draft.qty).toEqual({ a: 10, b: 12 });
        expect(missing).toEqual([{ name: "ويفر", pieces: 14 }, { name: "gone", pieces: 6 }]);
        // Today's prices, not the old ones.
        expect(draft.kept).toEqual({});
    });

    it("counts a shelf that is under zero as empty", () => {
        expect(fitShelf(take({ a: 3 }), on({ goods: [good("a", { free: -4 })] }))).toMatchObject({ draft: { qty: {} }, missing: [{ pieces: 3 }] });
    });
});

describe("goods on trial", () => {
    it("owe nothing, whatever was written before the switch was turned", () => {
        const view = viewList(take({ a: 12 }, { trial: true, off: 5_000, pay: { mode: "all" } }), on());
        expect(view).toMatchObject({ total: 240_000, off: 0, owed: 0, pay: 0 });
        expect(viewList(take({ a: 12 }, { trial: true, pay: { mode: "typed", amount: 50_000 } }), on())).toMatchObject({ owed: 0, pay: 50_000 });
        expect(viewList(take({ a: 12 }), on())).toMatchObject({ owed: 240_000 });
    });

    it("stay on trial when the list is opened again", () => {
        expect(draftOfMove(move([{ id: "a", qty: 12, price: 20_000 }], { kind: "trial" }), 0).trial).toBe(true);
    });
});

describe("a list the shop sent from its link", () => {
    const line = { product_id: "a", variant_id: null, name: "a", image: null, qty: 24, price: 18_000 };

    it("opens with what it asked for, at the prices it saw", () => {
        const draft = draftOfAsk({ ...start, qty: { b: 9 }, carrier: "garage" }, { note: "بسرعة", lines: [line] });
        expect(draft).toMatchObject({ qty: { a: 24 }, kept: { a: 18_000 }, note: "بسرعة", carrier: "garage" });
        expect(row(draft, on())).toMatchObject({ price: 18_000 });
        expect(viewList(draft, on())).toMatchObject({ total: 432_000, hasOldPrices: true });
    });

    it("says what the shelf cannot give", () => {
        const fitted = fitShelf(draftOfAsk(start, { note: null, lines: [line] }), on({ goods: [good("a", { free: 10 })] }));
        expect(fitted).toMatchObject({ draft: { qty: { a: 10 }, kept: { a: 18_000 } }, missing: [{ pieces: 14 }] });
    });
});

describe("asked once before saving", () => {
    const priced = (price: number) => setHand(take({ a: 12 }), row(take({ a: 12 }), on()), price);
    const asks = (draft: ListDraft, answered: string[] = [], before = 0, editing = false) => doubtOf(viewList(draft, on()), before, answered, editing);

    it("says when nobody gave a good its price yet, and does not hold a price by hand against a store price of nothing", () => {
        const of = on({ goods: [good("a", { online: 0, price: null })] });
        expect(row(take({ a: 2 }), of)).toMatchObject({ atCost: true, doubt: null });
        expect(row({ ...take({ a: 2 }), hand: { a: 30_000 } }, of)).toMatchObject({ price: 30_000, atCost: false, doubt: null });
    });

    it.each([[11_000, "cost"], [41_000, "online"], [11_999, "cost"]])("a price of %i by hand", (price, doubt) => {
        expect(asks(priced(price))).toMatchObject({ about: "price", row: { doubt } });
    });

    it("a price far under the usual one, when no cost is known", () => {
        const draft = setHand(take({ b: 1 }), row(take({ b: 1 }), on(), "b"), 2_000);
        expect(asks(draft)).toMatchObject({ about: "price", row: { doubt: "low" } });
    });

    it("nothing about an ordinary price, or one the app made itself", () => {
        expect(asks(priced(17_000))).toBeNull();
        expect(asks(take({ a: 60 }))).toBeNull();
    });

    it("a discount of 40% or more, and a payment 250,000 or more over the debt", () => {
        expect(asks(take({ a: 12 }, { off: 95_999 }))).toBeNull();
        expect(asks(take({ a: 12 }, { off: 96_000 }))).toMatchObject({ about: "off" });
        const paying = (amount: number) => take({ a: 12 }, { pay: { mode: "typed", amount } });
        expect(asks(paying(489_999))).toBeNull();
        expect(asks(paying(490_000))).toMatchObject({ about: "pay", over: 250_000 });
        expect(asks(paying(490_000), [], 100_000)).toBeNull();
        expect(asks(paying(490_000), [], 0, true)).toBeNull();
    });

    it("goes on to the next question after a yes, and asks again when the price changes", () => {
        const draft = { ...priced(11_000), off: 100_000 };
        const first = asks(draft);
        const second = asks(draft, [first?.key ?? ""]);
        expect(second).toMatchObject({ about: "off" });
        expect(asks(draft, [first?.key ?? "", second?.key ?? ""])).toBeNull();
        expect(asks(priced(10_000), [first?.key ?? ""])).toMatchObject({ about: "price" });
    });

    it("the safe answer puts the usual price back", () => {
        const draft = priced(11_000);
        const safe = dropOddPrices(draft, viewList(draft, on()));
        expect(row(safe, on())).toMatchObject({ price: 20_000, doubt: null });
    });
});
