// @vitest-environment node
import { describe, expect, it } from "vitest";
import { listCatalogue, parseList } from "./read-list";
import { aGood } from "./test-rows";

const goods = [{ key: "a", label: "ويفر" }, { key: "b", label: "دخون" }];
const reply = (lines: unknown[], shop = "") => JSON.stringify({ shop, lines });
const good = { said: "درزنين ويفر", ref: 1, sure: true, count: 2, unit: "dozen" };

describe("what Gemini read, made safe", () => {
    it("turns line numbers into the shop's own goods, and never into others", () => {
        expect(parseList(reply([good, { ...good, ref: 0, said: "عود" }, { ...good, ref: 9, said: "مسك" }, { ...good, ref: -1, said: "عنبر" }]), goods).lines.map((l) => l.key)).toEqual(["a", null, null, null]);
    });

    it("keeps a missing number or an unknown unit as not known, so the row asks", () => {
        expect(parseList(reply([{ ...good, count: null, unit: "" }, { ...good, count: 0, unit: "box" }, { ...good, count: "many" }]), goods).lines).toMatchObject([
            { count: null, unit: null }, { count: null, unit: null }, { count: null, unit: "dozen" },
        ]);
    });

    it("is not sure when Gemini does not say that it is", () => {
        expect(parseList(reply([{ said: "ويفر", ref: 1, count: 1, unit: "dozen" }]), goods).lines[0].sure).toBe(false);
    });

    it("cuts a page that is no list down to size, and drops lines with nothing in them", () => {
        const long = parseList(reply(Array.from({ length: 300 }, () => ({ ...good, said: "و".repeat(500), count: 1e9 })), "م".repeat(500)), goods);
        expect(long.lines).toHaveLength(80);
        expect(long.lines[0].said).toHaveLength(80);
        expect(long.lines[0].count).toBe(1_000);
        expect(long.shop).toHaveLength(80);
        expect(parseList(reply([{ ...good, ref: 0, said: "  " }, "nothing", null]), goods).lines).toEqual([]);
    });

    it("throws on a reply that is no list at all, so the other model is asked", () => {
        expect(() => parseList("sorry", goods)).toThrow();
        expect(() => parseList(JSON.stringify({ shop: "" }), goods)).toThrow();
    });
});

describe("the goods Gemini picks from", () => {
    it("puts what is on the shelf first, and shows both names of a good", () => {
        const lines = listCatalogue([aGood("sold-out", { free: 0 }), aGood("a", { name: "Wayfarer Eau de Parfum", short_name: "ويفر" })]);
        expect(lines.map((line) => line.key)).toEqual(["a", "sold-out"]);
        expect(lines[0].label).toContain("ويفر");
        expect(lines[0].label).toContain("Wayfarer");
    });
});
