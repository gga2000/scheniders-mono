import { describe, expect, it } from "vitest";
import { askBefore, billToDraft, billToSave, fillBill, inCurrency, lineOfGood, lineOfNew, newBill, setLine, viewBill, type BillDraft } from "./bill-draft";
import type { HeardBill } from "./heard-bill";
import type { Bill } from "./schemas";
import { aGood } from "./test-rows";

const TODAY = "2026-12-31";
const goods = [aGood("weaver", { cost: 14_000, online: 36_000 }), aGood("volaris", { cost: null, online: 34_000 })];
const ids = () => { let n = 0; return () => `n${++n}`; };
/** Part 19 of the database's own test. */
const bill = (): BillDraft => ({
    ...newBill(TODAY, 1500), supplier: " Golden Souk ", shipping: 100, work: 50_000,
    lines: [lineOfGood("1", goods[0], { qty: 30, unit: 20 }), lineOfGood("2", goods[1], { qty: 40, unit: 10 })],
});
const heard = (over: Partial<HeardBill> = {}): HeardBill => ({
    supplier: "Golden Souk", no: "2291", day: "2026-12-28", currency: "usd", total: 1000,
    lines: [
        { key: "weaver", name: "Weaver 100 ml", sure: true, pieces: 30, unit: 20, adds: true }, { key: "volaris", name: "Volaris", sure: false, pieces: 30, unit: 10, adds: true },
        { key: null, name: "Oud Royal", sure: false, pieces: 10, unit: 10, adds: true }, { key: "weaver", name: "Smudge", sure: true, pieces: 1, unit: 0, adds: false },
    ], ...over,
});

describe("a supplier's bill on the screen", () => {
    it("shows what each piece comes to at his door, and all of it", () => {
        const view = viewBill(bill(), goods);
        expect(view.rows.map((row) => [row.landed, row.cost])).toEqual([[35_500, 14_000], [17_750, null]]);
        expect(view).toMatchObject({ sum: 1000, total: 1000, atDoor: 1_775_000, dearer: 18, pieces: 70, ready: true });
    });

    it("is not ready without a supplier, a dollar, or a number on every line", () => {
        expect(viewBill({ ...bill(), supplier: " " }, goods).ready).toBe(false);
        expect(viewBill({ ...bill(), rate: 0 }, goods).ready).toBe(false);
        expect(viewBill(setLine(bill(), "1", { unit: 0 }), goods).ready).toBe(false);
        expect(viewBill(newBill(TODAY, 1500), goods).ready).toBe(false);
    });

    it("saves goods, new products and what is not goods each as what they are", () => {
        const draft = { ...bill(), paid: 5000, lines: [...bill().lines, lineOfNew("new", " Oud Royal ", { qty: 5, unit: 2 }), { ...lineOfNew("x", "Stands", { qty: 1, unit: 3 }), as: "other" as const }] };
        const saved = billToSave(draft, viewBill(draft, goods), { bill: "b", pay: "p" });
        expect(saved).toMatchObject({ supplier: "Golden Souk", rate: 1500, total: 1013, paid: { id: "p", amount: 1013 } });
        expect(saved.lines.map((line) => [line.product_id, line.name, line.made])).toEqual([["weaver", "weaver", false], ["volaris", "volaris", false], ["new", "Oud Royal", true], [null, "Stands", false]]);
        expect(viewBill(draft, goods).pieces).toBe(75);
    });

    it("counts dinars with no dollar and no customs", () => {
        const dinars = inCurrency(bill(), "iqd");
        expect(dinars).toMatchObject({ customs: 0, shipping: 0 });
        expect(billToSave(dinars, viewBill(dinars, goods), { bill: "b", pay: "p" }).rate).toBeNull();
        expect(inCurrency(dinars, "usd").customs).toBe(5);
    });
});

describe("a bill read off its photo", () => {
    it("fills the lines, and marks the ones his eye should see", () => {
        const draft = fillBill(newBill(TODAY, 1500), heard(), goods, TODAY, ids());
        expect(draft).toMatchObject({ supplier: "Golden Souk", note: "2291", day: "2026-12-28", currency: "usd", total: null, customs: 5 });
        expect(draft.lines.map((line) => [line.as, line.name, line.doubt])).toEqual([["good", "weaver", null], ["good", "volaris", "good"], ["new", "Oud Royal", "new"], ["good", "weaver", "numbers"]]);
        expect(draft.lines[1].said).toBe("Volaris");
    });

    it("keeps the bill's own total when it is not what the lines come to, and turns dirhams into dollars", () => {
        expect(fillBill(newBill(TODAY, 1500), heard({ total: 950 }), goods, TODAY, ids()).total).toBe(950);
        const dirhams = fillBill(newBill(TODAY, 1500), heard({ currency: "aed", total: 3672.5 }), goods, TODAY, ids());
        expect(dirhams.lines[0].unit).toBe(5.4459);
        expect(dirhams).toMatchObject({ currency: "usd", total: 1000 });
    });

    it("does not believe a day that cannot be", () => {
        for (const day of ["2027-02-01", "2019-12-28", null]) expect(fillBill(newBill(TODAY, 1500), heard({ day }), goods, TODAY, ids()).day).toBe(TODAY);
    });
});

describe("what is asked before saving", () => {
    it("asks about lines he did not look at, a total far off, and goods dearer than his own price, one at a time", () => {
        const draft = { ...bill(), total: 700, lines: [lineOfGood("1", goods[0], { qty: 30, unit: 40, doubt: "good" as const })] };
        const view = viewBill(draft, goods);
        expect(askBefore(view, [])?.about).toBe("read");
        expect(askBefore(view, ["read"])).toMatchObject({ about: "total", sum: 1200, total: 700 });
        expect(askBefore(viewBill({ ...draft, total: null }, goods), ["read"])).toMatchObject({ about: "over", row: { overOnline: 36_000 }, more: 0 });
        expect(askBefore(view, ["read", "total", "over"])).toBeNull();
        expect(askBefore(viewBill(bill(), goods), [])).toBeNull();
    });
});

describe("a saved bill written again", () => {
    const saved: Bill = {
        today: TODAY, usd_rate: 1520, id: "old", supplier: "Golden Souk", day: "2026-12-20", currency: "usd", rate: 1500, total: 900, due_on: "2027-01-10", note: null, shipping: 10, customs: 5, work: 0, spread: "piece",
        voided: false, replaced: false, rev: 3, pays: [],
        lines: [{ product_id: "p", variant_id: null, name: "Oud", image: null, qty: 100, unit: 10, landed: 15_000, made: true, cost: 15_000, unpriced: true }, { product_id: null, variant_id: null, name: "Stands", image: null, qty: 1, unit: 1, landed: 1, made: false, cost: null, unpriced: false }],
    };
    it("stands as it was, keeps the product it made, and says which one it replaces", () => {
        const draft = billToDraft(saved);
        expect(draft).toMatchObject({ rate: 1500, total: 900, dueOn: "2027-01-10", note: "" });
        const again = billToSave(draft, viewBill(draft, []), { bill: "new", pay: "p" }, saved);
        expect(again).toMatchObject({ id: "new", replaces: "old", rev: 3, total: 900 });
        expect(again.lines.map((line) => [line.product_id, line.made])).toEqual([["p", true], [null, false]]);
    });
});
