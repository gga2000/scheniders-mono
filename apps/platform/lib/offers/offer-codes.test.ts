import { describe, expect, it } from "vitest";
import { ar } from "@/lib/i18n-offer-codes";
import { en } from "@/lib/i18n-offer-codes.en";
import { NEW_DRAFT, rowFromDraft, type BuilderOfferRow, type OfferDraft } from "./builder-model";
import { CODE_PATTERN, cleanCode, codeLines, codeLink, codeState, commissionOf, commissionOk, dealFigures, giveDraft, giveOf, giveOk, lineMatches, offerForGive, offersLeftBehind, partnerTotals, randomCodes, sameOnEveryOrder, sortPartners, statementText, type Balance, type CodeRow, type CodeStat, type Give, type Partner } from "./offer-codes";

const NOW = Date.parse("2026-12-24T12:00:00Z");
const code = (over: Partial<CodeRow>): CodeRow => ({ id: "c1", code: "SARA10", kind: "code", label: null, offer_id: "o1", partner_id: null, batch_id: null, landing_product_id: null, is_active: true, ends_at: null, max_uses: null, once_per_phone: true, created_at: "2026-12-01T00:00:00Z", ...over });
const stat = (over: Partial<CodeStat>): CodeStat => ({ code_id: "c1", visits: 0, used: 0, orders: 0, delivered: 0, open: 0, returned: 0, cancelled: 0, sales: 0, saved: 0, ...over });
const balance = (over: Partial<Balance>): Balance => ({ partner_id: "p1", visits: 0, delivered: 0, open: 0, returned: 0, cancelled: 0, sales: 0, earned: 0, waiting: 0, paid: 0, owed: 0, ...over });
const partner = (id: string): Partner => ({ id, name: id, platform: null, handle: null, phone: null, commission_kind: "fixed", commission_value: 2000, is_active: true, created_at: "2026-12-01T00:00:00Z" });

describe("codes as lines", () => {
    it("makes one line of a batch, with its sums, running while any code can", () => {
        const rows = [code({ id: "a", batch_id: "b", max_uses: 1 }), code({ id: "c", batch_id: "b", max_uses: 1 }), code({ id: "d", created_at: "2026-12-20T00:00:00Z" })];
        const lines = codeLines(rows, [stat({ code_id: "a", used: 1, orders: 1, sales: 9000 }), stat({ code_id: "c", orders: 2, sales: 1000 })], NOW);
        expect(lines.map((l) => l.key)).toEqual(["d", "b"]);
        expect(lines[1]).toMatchObject({ kind: "batch", state: "live", stat: { orders: 3, sales: 10_000, used: 1 } });
    });
    it("says why a code stopped", () => {
        expect(codeState(code({}), 5, NOW)).toBe("live");
        expect(codeState(code({ is_active: false }), 0, NOW)).toBe("off");
        expect(codeState(code({ ends_at: "2026-12-24T12:00:00Z" }), 0, NOW)).toBe("ended");
        expect(codeState(code({ max_uses: 5 }), 5, NOW)).toBe("used_up");
    });
});

describe("making codes", () => {
    it("makes the asked number, all different and all legal", () => {
        const codes = randomCodes(500, "GIFT");
        expect(new Set(codes).size).toBe(500);
        expect(codes.every((c) => CODE_PATTERN.test(c) && !/[01ILO]/.test(c.slice(5)))).toBe(true);
    });
    it("keeps only what a code can hold", () => {
        expect(cleanCode("sara ١٠ خصم!")).toBe("SARA-10-");
        expect(cleanCode("سارة")).toBe("");
    });
    it("links to the store's code address", () => {
        expect(codeLink("https://shop.usefermi.com/", "SARA10")).toBe("https://shop.usefermi.com/o/SARA10");
    });
    it("makes a simple offer that only a code opens", () => {
        expect(giveDraft({ kind: "percent", value: 10 })).toMatchObject({ access: "key", scopeKind: "store", rewardKind: "percent", rewardValue: 10, minSubtotalIqd: null });
        expect(giveDraft({ kind: "none" })).toBeNull();
        expect(giveOk({ kind: "percent", value: 100 })).toBe(false);
        expect(giveOk({ kind: "order_amount", value: null })).toBe(false);
        expect(giveOk({ kind: "offer", offerId: "" })).toBe(false);
    });
});

describe("one offer for the codes that give the same thing", () => {
    const t = (key: string) => key;
    const made = (id: string, give: Give, over: Partial<OfferDraft> = {}): BuilderOfferRow => ({ ...rowFromDraft({ ...(giveDraft(give) ?? NEW_DRAFT), ...over }, id), id, created_at: "2026-12-01T00:00:00Z", loss_confirmed_at: null });
    const ten: Give = { kind: "percent", value: 10 };
    const plain = made("ten", ten);

    it("uses the discount the shop has, never one with a condition, a limit or an end", () => {
        expect(offerForGive(ten, [plain], t)).toEqual({ id: "ten" });
        const others = [made("a", ten, { minSubtotalIqd: 50_000 }), made("b", ten, { maxOrders: 100 }), made("c", ten, { endsOn: "2027-01-01" }), made("d", ten, { oncePerPhone: true }), made("e", ten, { isActive: false }), made("f", ten, { access: "auto" }), made("g", { kind: "percent", value: 15 })];
        for (const o of others) expect(offerForGive(ten, [o], t), o.id).toMatchObject({ draft: { rewardValue: 10 }, name: "ob.reward.percent" });
        expect(offerForGive({ kind: "none" }, [plain], t)).toBeNull();
        expect(offerForGive({ kind: "offer", offerId: "a" }, others, t)).toEqual({ id: "a" });
    });
    it("reads an offer back as the choice that made it", () => {
        for (const give of [ten, { kind: "order_amount", value: 5000 }, { kind: "free_delivery" }] satisfies Give[]) expect(giveOf(made("x", give))).toEqual(give);
        expect(giveOf(made("x", ten, { minPieces: 2 }))).toEqual({ kind: "offer", offerId: "x" });
        expect(giveOf(undefined)).toEqual({ kind: "none" });
    });
    it("lets a discount go only with the last code that opens it", () => {
        const a = code({ id: "a", offer_id: "ten" });
        const b = code({ id: "b", offer_id: "ten" });
        const own = made("own", ten, { minSubtotalIqd: 50_000 });
        expect(offersLeftBehind([a], [a, b], [plain])).toEqual([]);
        expect(offersLeftBehind([a, b], [a, b], [plain])).toEqual([plain]);
        expect(offersLeftBehind([code({ id: "c", offer_id: "own" })], [], [own, plain])).toEqual([]);
    });
});

it("finds a code by its letters, its name or its creator", () => {
    const [line] = codeLines([code({ id: "a", code: "GIFT-7KX2", batch_id: "b", label: "كارت بالعلبة" }), code({ id: "c", code: "GIFT-9QWE", batch_id: "b", label: "كارت بالعلبة" })], [], NOW);
    for (const find of ["", " 9qwe ", "كارت", "سار"]) expect(lineMatches(line, "سارة", find), find).toBe(true);
    expect(lineMatches(line, undefined, "سار")).toBe(false);
});

describe("what a partner earns", () => {
    it("is a sum per order, or a part of the goods, never more than the goods", () => {
        expect(commissionOf({ kind: "fixed", value: 2000 }, 25_000)).toBe(2000);
        expect(commissionOf({ kind: "percent", value: 10 }, 25_250)).toBe(2525);
        expect(commissionOf({ kind: "fixed", value: 9000 }, 5000)).toBe(5000);
        expect(commissionOf({ kind: "fixed", value: 9000 }, 0)).toBe(0);
        expect(commissionOk({ kind: "percent", value: 91 })).toBe(false);
    });
    it("shows one order's figures at the middle price", () => {
        const products = [{ price: 10_000, cost: 4_000 }, { price: 25_000, cost: 10_000 }, { price: 90_000, cost: 50_000 }, { price: 1, cost: 0 }];
        // 25,000 less 10% = 22,500; less cost 10,000, 55 per order and 2,000.
        expect(dealFigures(products, giveDraft({ kind: "percent", value: 10 }), { kind: "fixed", value: 2000 }, 55, 5000)).toEqual({ price: 25_000, shopperSaves: 2_500, partnerGets: 2000, kept: 10_445 });
        // Free delivery costs the shop the fee; the commission is of the goods.
        expect(dealFigures(products, giveDraft({ kind: "free_delivery" }), { kind: "percent", value: 10 }, 55, 5000)).toEqual({ price: 25_000, shopperSaves: 5000, partnerGets: 2500, kept: 7_445 });
        // Nobody's code: the shop's own discount only.
        expect(dealFigures(products, giveDraft({ kind: "order_amount", value: 5000 }), null, 55, 5000)).toEqual({ price: 25_000, shopperSaves: 5000, partnerGets: 0, kept: 9_945 });
        expect(dealFigures([{ price: 1, cost: 0 }], null, { kind: "fixed", value: 1 }, 55, 0)).toBeNull();
    });
    it("gives figures only for a discount every order gets", () => {
        const plain = { ...NEW_DRAFT, minSubtotalIqd: null, rewardKind: "percent" as const, rewardValue: 10 };
        expect(sameOnEveryOrder(plain)).toBe(true);
        for (const over of [{ minSubtotalIqd: 50_000 }, { minPieces: 2 }, { governorates: ["BG" as const] }, { scopeKind: "products" as const }, { rewardKind: "fixed_price" as const }]) expect(sameOnEveryOrder({ ...plain, ...over })).toBe(false);
    });
    it("never lets one partner's advance hide what another is owed", () => {
        expect(partnerTotals([balance({ owed: 6000, paid: 4000 }), balance({ partner_id: "p2", owed: -5000, paid: 9000 })])).toMatchObject({ owed: 6000, paid: 13_000 });
    });
    it("puts who is owed the most first, and who stopped and is owed nothing last", () => {
        const codes = [code({ partner_id: "p2" }), code({ partner_id: "p3" }), code({ partner_id: "p4", is_active: false })];
        const balances = [balance({ owed: 6000 }), balance({ partner_id: "p2", owed: -1 }), balance({ partner_id: "p4", sales: 90_000 })];
        expect(sortPartners([partner("p4"), partner("p2"), partner("p1"), partner("p3")], balances, codes).map((r) => r.partner.id)).toEqual(["p1", "p3", "p2", "p4"]);
    });
});

it("writes a statement with the partner's own numbers only", () => {
    const words = en;
    const t = (key: string, vars?: Record<string, string | number>) => Object.entries(vars ?? {}).reduce((s, [k, v]) => s.replace(`{${k}}`, String(v)), words[key]);
    const order = { order_id: "o", order_no: "4261", placed_at: "2026-12-01T00:00:00Z", delivered_at: "2026-12-04T00:00:00Z", code_id: "c1", outcome: "delivered" as const, own_order: false, base: 20_000, commission: 2000 };
    const text = statementText(t, { name: "Sara" }, balance({ delivered: 1, open: 6, earned: 2000, owed: 2000 }), [order, { ...order, order_no: "4262", outcome: "open" }], String, (iso) => iso.slice(0, 10));
    expect(text).toContain("2026-12-04 · 4261 · 2000");
    expect(text).toContain("not counted yet: 6");
    expect(text).not.toContain("4262");
});

it("says everything in both languages", () => {
    // Arabic has more plural forms.
    const keys = (words: Record<string, string>) => Object.keys(words).filter((k) => !/\.(one|two|few|many|zero)$/.test(k)).sort();
    expect(keys(ar)).toEqual(keys(en));
});
