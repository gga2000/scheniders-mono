import { describe, expect, it } from "vitest";
import type { SectionInstance } from "@scheniders/shared";
import { floats, readPage } from "./block-numbers";

const page: SectionInstance[] = (
    [
        ["hero", "hero_image"],
        ["story", "brand_story"],
        ["grid", "product_grid"],
        ["faq", "faq_accordion"],
    ] as const
).map(([id, type]) => ({ id, type, enabled: true, base: {} }));
const counted = (visits: number, blocks: Record<string, [reached: number, tapped: number]>) => ({
    visits,
    blocks: new Map(Object.entries(blocks).map(([id, [reached, tapped]]) => [id, { reached, tapped }])),
});

describe("readPage", () => {
    it("shows shares of visits, taps as shares of who got there, and the block that loses most", () => {
        const { rows, stop } = readPage(page, counted(200, { hero: [200, 10], story: [164, 2], grid: [80, 30], faq: [70, 0] }));
        expect(rows.map((r) => [r.reached, r.tapped])).toEqual([[100, 5], [82, 1], [40, 38], [35, 0]]);
        expect(stop).toEqual({ id: "story", left: 51, canMoveDown: true });
    });

    it("never says to move what sells, and leaves alone a block people tap to leave", () => {
        expect(readPage(page, counted(100, { hero: [100, 3], story: [95, 0], grid: [90, 5], faq: [20, 0] })).stop).toMatchObject({ id: "grid", canMoveDown: false });
        expect(readPage(page, counted(100, { hero: [100, 3], story: [95, 0], grid: [90, 80], faq: [20, 0] })).stop).toBeNull();
    });

    it("stays quiet on a handful of visits, a gentle page and the last block", () => {
        expect(readPage(page, counted(10, { hero: [10, 0], story: [10, 0], grid: [1, 0], faq: [1, 0] })).stop).toBeNull();
        expect(readPage(page, counted(100, { hero: [100, 0], story: [95, 0], grid: [90, 0], faq: [85, 0] })).stop).toBeNull();
    });

    it("notices counts taken in another order, and blocks never counted", () => {
        const moved = readPage(page, counted(100, { hero: [100, 0], story: [30, 0], grid: [90, 0] }));
        expect(moved.orderChanged).toBe(true);
        expect(moved.stop).toBeNull();
        expect(moved.rows[3]).toMatchObject({ reached: null, tapped: 0 });
    });
});

it("tells what floats over the page from what stands in it", () => {
    const search = (sticky: boolean): SectionInstance => ({ id: "s", type: "search_bar_live", enabled: true, base: { show_cart: true, sticky } });
    expect(floats({ id: "b", type: "sticky_cta_bar", enabled: true, base: {} })).toBe(true);
    expect(floats(search(true))).toBe(true);
    expect(floats(search(false))).toBe(false);
    expect(page.some(floats)).toBe(false);
});
