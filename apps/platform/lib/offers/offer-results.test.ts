import { describe, expect, it } from "vitest";
import { bestRow, compared, dayBars, resultRows, sortRows, tabsOf, type OfferResults, type ResultGroup } from "./offer-results";
import type { BuilderOfferRow } from "./builder-model";
import { groupBumps, type BumpRow, type DealRow } from "./offers-view";

const NOW = Date.parse("2026-12-24T12:00:00Z");

const counts = (over: Partial<OfferResults["sources"][number]> = {}) => ({
    orders: 0,
    delivered: 0,
    returned: 0,
    cancelled: 0,
    open: 0,
    sales: 0,
    saved: null,
    kept: 0,
    cost_missing: 0,
    ...over,
});
const group = (over: Partial<ResultGroup> = {}): ResultGroup => ({ ...counts(), saved: 0, order_kept: 0, order_kept_count: 0, ...over }) as ResultGroup;
const results = (over: Partial<OfferResults> = {}): OfferResults => ({ can_see_cost: true, sources: [], events: [], groups: { with: group(), without: group() }, daily: [], ...over });

const offer = (id: string, over: Partial<BuilderOfferRow> = {}): BuilderOfferRow => ({
    id,
    name: id,
    scope_kind: "store",
    group_id: null,
    product_ids: null,
    min_subtotal_iqd: null,
    min_pieces: null,
    governorates: null,
    reward_kind: "percent",
    reward_value: 10,
    is_active: true,
    combines: true,
    starts_at: null,
    ends_at: null,
    loss_confirmed_at: null,
    access: "auto",
    max_orders: null,
    once_per_phone: false,
    show_left: false,
    created_at: "2026-12-01T00:00:00Z",
    ...over,
});
const deal = (id: string, over: Partial<DealRow> = {}): DealRow => ({
    id,
    name: id,
    offer_product_id: "p",
    trigger_product_ids: [],
    trigger_category_ids: [],
    offer_price: 19000,
    window_minutes: 10,
    is_active: true,
    look: "card",
    copy: null,
    last_chance_product_id: null,
    last_chance_price: null,
    loss_confirmed_at: null,
    display_order: 0,
    starts_at: null,
    ends_at: null,
    ...over,
});
const bump = (id: string, productId: string, over: Partial<BumpRow> = {}): BumpRow => ({
    id,
    product_id: productId,
    bump_product_id: "extra",
    discount_percentage: 0,
    fixed_price: 5000,
    is_active: true,
    headline: "Add it",
    description: null,
    display_order: 0,
    loss_confirmed_at: null,
    starts_at: null,
    ends_at: null,
    ...over,
});
const NO_SHOP = { offers: [], deals: [], bumps: [] };

describe("resultRows", () => {
    it("adds up a form add-on saved as one row per product", () => {
        const bumps = groupBumps([bump("b1", "x"), bump("b2", "y")]);
        const rows = resultRows(
            results({
                sources: [
                    { kind: "bump", id: "b1", name: "Add it", ...counts({ orders: 2, delivered: 2, kept: 4000 }) },
                    { kind: "bump", id: "b2", name: "Add it", ...counts({ orders: 3, delivered: 1, returned: 2, kept: 2000, cost_missing: 1 }) },
                ],
                events: [
                    { kind: "bump", id: "b1", placement: "form", shown: 20, taken: 2 },
                    { kind: "bump", id: "b2", placement: "form", shown: 30, taken: 3 },
                ],
            }),
            { offers: [], deals: [], bumps },
            NOW,
        );
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ ids: ["b1", "b2"], tab: "addon", orders: 5, delivered: 3, returned: 2, kept: 6000, costMissing: 1, saved: null, shown: 50, taken: 5 });
    });

    it("counts the last chance as taken, not as another shopper who saw it", () => {
        const [row] = resultRows(
            results({
                sources: [{ kind: "deal", id: "d", name: null, ...counts({ orders: 12 }) }],
                events: [
                    { kind: "deal", id: "d", placement: "after_order", shown: 38, taken: 10 },
                    { kind: "deal", id: "d", placement: "last_chance", shown: 20, taken: 2 },
                ],
            }),
            { ...NO_SHOP, deals: [deal("d")] },
            NOW,
        );
        expect(row).toMatchObject({ shown: 38, taken: 12 });
    });

    it("lists a running offer with no orders, and drops an idle one that is off or not started", () => {
        const rows = resultRows(
            results(),
            {
                offers: [offer("on"), offer("off", { is_active: false }), offer("later", { starts_at: "2027-01-01T00:00:00Z" })],
                deals: [deal("d-on"), deal("d-off", { is_active: false }), deal("d-over", { ends_at: "2026-12-01T00:00:00Z" })],
                bumps: groupBumps([bump("b-on", "x"), bump("b-off", "x", { is_active: false, fixed_price: 1 })]),
            },
            NOW,
        );
        expect(rows.map((r) => r.ids[0]).sort()).toEqual(["b-on", "d-on", "on"]);
        expect(rows.every((r) => r.orders === 0 && r.live === true)).toBe(true);
    });

    it("keeps the history of an offer switched off or deleted", () => {
        const source = (kind: "offer" | "deal", id: string) => ({ kind, id, name: `${id} name`, ...counts({ orders: 4 }) });
        const rows = resultRows(results({ sources: [source("offer", "off"), source("offer", "gone"), source("deal", "gone-deal")] }), { ...NO_SHOP, offers: [offer("off", { is_active: false })] }, NOW);
        expect(rows.map((r) => [r.ids[0], r.live, r.name])).toEqual([
            ["off", false, "off name"],
            ["gone", null, "gone name"],
            ["gone-deal", null, "gone-deal name"],
        ]);
    });

    it("sorts offers, delivery, add-ons and codes into their tabs", () => {
        const rows = resultRows(
            results({ sources: [{ kind: "code", id: "eid20", name: "EID20", ...counts({ orders: 1, saved: 3000 }) }] }),
            { offers: [offer("pct"), offer("free", { reward_kind: "free_delivery", reward_value: null })], deals: [deal("d")], bumps: [] },
            NOW,
        );
        expect(Object.fromEntries(rows.map((r) => [r.ids[0], r.tab]))).toEqual({ eid20: "code", pct: "discount", free: "delivery", d: "addon" });
        expect(tabsOf(rows)).toEqual(["discount", "delivery", "addon", "code"]);
        expect(rows.find((r) => r.kind === "code")).toMatchObject({ saved: 3000, live: null });
    });

    it("says nothing about what was kept to a member who may not see cost", () => {
        const [row] = resultRows(results({ can_see_cost: false, sources: [{ kind: "code", id: "a", name: "A", ...counts({ orders: 1, kept: null, cost_missing: null }) }] }), NO_SHOP, NOW);
        expect(row).toMatchObject({ kept: null, costMissing: 0 });
    });
});

describe("sortRows", () => {
    it("puts the highest first and a missing figure last", () => {
        const rows = resultRows(
            results({
                sources: [
                    { kind: "code", id: "low", name: null, ...counts({ orders: 9, saved: 100, kept: -500 }) },
                    { kind: "code", id: "high", name: null, ...counts({ orders: 1, saved: 900, kept: 700 }) },
                    { kind: "deal", id: "none", name: null, ...counts({ orders: 5, kept: 0 }) },
                ],
            }),
            NO_SHOP,
            NOW,
        );
        const ids = (by: "kept" | "orders" | "saved") => sortRows(rows, by).map((r) => r.ids[0]);
        expect(ids("kept")).toEqual(["high", "none", "low"]);
        expect(ids("orders")).toEqual(["low", "none", "high"]);
        expect(ids("saved")).toEqual(["high", "low", "none"]);
    });
});

describe("bestRow", () => {
    const code = (id: string, c: Parameters<typeof counts>[0]) => ({ kind: "code" as const, id, name: null, ...counts(c) });
    const best = (...sources: ReturnType<typeof code>[]) => bestRow(resultRows(results({ sources }), NO_SHOP, NOW))?.ids[0] ?? null;
    it("is the one that kept the most, not the one with most orders", () => {
        expect(best(code("busy", { orders: 9, kept: 100 }), code("rich", { orders: 2, kept: 700 }))).toBe("rich");
    });
    it("names none when there is nothing to beat, or nothing was won", () => {
        expect(best(code("only", { orders: 9, kept: 100 }))).toBeNull();
        expect(best(code("a", { orders: 2, kept: 0 }), code("b", { orders: 3, kept: -50 }))).toBeNull();
    });
});

describe("compared", () => {
    it("works out each rate from the orders it is about", () => {
        expect(compared(group({ orders: 30, delivered: 12, returned: 4, cancelled: 4, open: 10, sales: 600000, order_kept: 110000, order_kept_count: 11 }))).toEqual({
            finished: 20,
            averageOrder: 50000,
            deliveredPer100: 60,
            returnedPer100: 25,
            // One of the 12 has no cost on file and is left out of both sides.
            keptPerOrder: 10000,
        });
    });
    it("shows nothing rather than a zero when no order finished", () => {
        expect(compared(group({ orders: 3, open: 3 }))).toEqual({ finished: 0, averageOrder: null, deliveredPer100: null, returnedPer100: null, keptPerOrder: null });
        expect(compared(group({ delivered: 1, order_kept: null, order_kept_count: null })).keptPerOrder).toBeNull();
    });
});

describe("dayBars", () => {
    it("has a bar for every Baghdad day, quiet ones too", () => {
        const bars = dayBars([{ day: "2026-12-24", orders: 2 }, { day: "2026-12-17", orders: 5 }], 7, NOW);
        expect(bars).toHaveLength(8);
        expect(bars[0]).toEqual({ from: "2026-12-17", to: "2026-12-17", orders: 5 });
        expect(bars[7]).toEqual({ from: "2026-12-24", to: "2026-12-24", orders: 2 });
        // 22:00 in London is already the next day in Baghdad.
        expect(dayBars([], 7, Date.parse("2026-12-24T22:00:00Z"))[7].to).toBe("2026-12-25");
    });
    it("groups a year into weeks that end today and loses no order", () => {
        const bars = dayBars([{ day: "2026-12-18", orders: 1 }, { day: "2026-12-24", orders: 2 }, { day: "2025-12-24", orders: 4 }], 365, NOW);
        expect(bars[bars.length - 1]).toEqual({ from: "2026-12-18", to: "2026-12-24", orders: 3 });
        expect(bars.reduce((n, b) => n + b.orders, 0)).toBe(7);
    });
});
