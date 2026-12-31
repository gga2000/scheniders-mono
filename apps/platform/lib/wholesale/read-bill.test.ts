// @vitest-environment node
import { describe, expect, it } from "vitest";
import { parseBill } from "./read-bill";

const goods = [{ key: "a", label: "Weaver" }, { key: "b", label: "Volaris" }];
const line = { name: "Weaver 100 ml", ref: 1, sure: true, count: 10, pack: 24, price: 228, amount: 2280 };
const reply = (lines: unknown[], over = {}) => JSON.stringify({ supplier: "Golden Souk", no: "2291", day: "2026-12-28", currency: "USD", total: 2280, lines, ...over });

describe("what Gemini read off a supplier's bill, made safe", () => {
    it("counts cartons in pieces, and a piece's own price from the line's total", () => {
        expect(parseBill(reply([line]), goods)).toEqual({
            supplier: "Golden Souk", no: "2291", day: "2026-12-28", currency: "usd", total: 2280, lines: [{ key: "a", name: "Weaver 100 ml", sure: true, pieces: 240, unit: 9.5, adds: true }],
        });
        expect(parseBill(reply([{ ...line, count: 3, pack: null, price: 10, amount: null }]), goods).lines[0]).toMatchObject({ pieces: 3, unit: 10, adds: true });
        expect(parseBill(reply([{ ...line, count: 3, pack: 12, price: null, amount: 100 }]), goods).lines[0]).toMatchObject({ pieces: 36, unit: 2.7778, adds: true });
    });

    it("says when the numbers of a line do not add up, or one is missing", () => {
        const adds = (change: object) => parseBill(reply([{ ...line, ...change }]), goods).lines[0].adds;
        expect(adds({ amount: 2208 })).toBe(false);
        expect(adds({ amount: 2280.01 })).toBe(true);
        expect(adds({ count: null })).toBe(false);
        expect(parseBill(reply([{ ...line, price: null, amount: null }]), goods).lines[0]).toMatchObject({ unit: 0, adds: false });
    });

    it("names only his own goods, real days and moneys it knows", () => {
        const read = parseBill(reply([{ ...line, ref: 9 }, { ...line, ref: 0, name: " " }, "nothing", { ...line, ref: 2, name: "x".repeat(500) }], { day: "28/12/2026", currency: "CNY", total: -4 }), goods);
        expect(read).toMatchObject({ day: null, currency: null, total: null });
        expect(read.lines.map((one) => one.key)).toEqual([null, "b"]);
        expect(read.lines[1].name).toHaveLength(120);
        expect(parseBill(reply(Array.from({ length: 300 }, () => line)), goods).lines).toHaveLength(120);
    });

    it("throws on a reply that is no bill at all, so the other model is asked", () => {
        expect(() => parseBill("sorry", goods)).toThrow();
        expect(() => parseBill(JSON.stringify({ supplier: "x" }), goods)).toThrow();
    });
});
