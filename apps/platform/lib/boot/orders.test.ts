// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

const H = vi.hoisted(() => ({
    reported: [] as unknown[],
    calls: [] as unknown[][],
    profile: { kind: "row", profile: { current_tenant_id: "t-1" as string | null } } as Record<string, unknown>,
}));
vi.mock("@/lib/report-error", () => ({ reportError: (err: unknown) => H.reported.push(err) }));
vi.mock("@/lib/session-context", () => ({ readProfileRow: async () => H.profile }));
vi.mock("@/lib/orders/window-read", () => ({
    readLatestUpdatedAt: async (_client: unknown, tenantId: string) => { H.calls.push(["mark", tenantId]); return "2026-12-24T09:00:00Z"; },
    readNarrowWindow: async (_client: unknown, tenantId: string, window: { fromDay: string }) => {
        H.calls.push(["rows", tenantId, window.fromDay]);
        return [{ id: "o-1", tenant_id: tenantId, created_at: "2026-12-24T08:00:00Z" }];
    },
}));

import { baghdadDayKey, windowCacheKey, windowFromDateFilter } from "@/lib/order-window";
import { BOOK_INDEX_KEY } from "@/lib/orders/persisted-book";
import { BOOT_ORDERS_GLOBAL, bootOrdersWindow } from "./orders";
import { readBootOrders } from "./orders-read";
import { BOOT_ORDERS_MAX_AGE_MS, takeBootOrders } from "./orders-take";
import { BOOT_SCRIPT } from "./script";

const NOW = Date.parse("2026-12-24T22:30:00Z"); // 25 December in Baghdad
const client = {} as SupabaseClient;

beforeEach(() => {
    localStorage.clear();
    H.reported.length = 0;
    H.calls.length = 0;
    H.profile = { kind: "row", profile: { current_tenant_id: "t-1" } };
});
afterEach(() => { delete window[BOOT_ORDERS_GLOBAL]; });

describe("the window it reads", () => {
    it("is the user's own saved filter, else today in Baghdad", () => {
        const saved = JSON.stringify([["u-1", "2026-12-20", "2026-12-22"], ["u-2", "2026-12-01", "2026-12-01"]]);
        expect(bootOrdersWindow(saved, "u-1", NOW)).toMatchObject({ fromDay: "2026-12-20", toDay: "2026-12-22" });
        expect(bootOrdersWindow(saved, "u-3", NOW)).toMatchObject({ fromDay: "2026-12-25", toDay: "2026-12-25" });
        expect(bootOrdersWindow(null, "u-1", NOW)).toMatchObject({ fromDay: "2026-12-25" });
    });

    it("is none for a wide or open window, or a request that is not one", () => {
        for (const saved of ['[["u-1","2026-11-01","2026-12-22"]]', '[["u-1","",""]]', "not json", '[["u-1","x","y"]]', "{}"]) {
            expect(bootOrdersWindow(saved, "u-1", NOW)).toBeNull();
        }
    });
});

describe("reading it", () => {
    it("reads the shop the profile has open, the mark before the rows", async () => {
        const list = await readBootOrders(client, "u-1", null, NOW);
        expect(H.calls).toEqual([["mark", "t-1"], ["rows", "t-1", "2026-12-25"]]);
        expect(list).toMatchObject({ userId: "u-1", tenantId: "t-1", windowKey: windowCacheKey(windowFromDateFilter("2026-12-25", "2026-12-25")) });
    });

    it("reads nothing without a shop, and fails when the profile cannot be read", async () => {
        H.profile = { kind: "row", profile: { current_tenant_id: null } };
        expect(await readBootOrders(client, "u-1", null, NOW)).toBeNull();
        H.profile = { kind: "failed", message: "timeout" };
        await expect(readBootOrders(client, "u-1", null, NOW)).rejects.toThrow("profile read failed");
        expect(H.calls).toEqual([]);
    });
});

describe("taking it", () => {
    const want = { userId: "u-1", tenantId: "t-1", windowKey: "1-2" };
    const body = { v: 1, ...want, mark: null, rows: [{ id: "o-1", tenant_id: "t-1", created_at: "2026-12-24T08:00:00Z" }] };
    const leave = (over: object, at = Date.now(), status = 200) => {
        window[BOOT_ORDERS_GLOBAL] = Promise.resolve({ status, body: { ...body, ...over }, at });
    };

    it("is taken once", async () => {
        leave({});
        expect(await takeBootOrders(want)).toEqual(body);
        expect(await takeBootOrders(want)).toBeNull();
    });

    it("is refused for another user, shop or window, another shop's rows, an old or failed answer", async () => {
        for (const over of [{ userId: "u-2" }, { tenantId: "t-2" }, { windowKey: "3-4" }, { rows: [{ ...body.rows[0], tenant_id: "t-2" }] }]) {
            leave(over);
            expect(await takeBootOrders(want)).toBeNull();
        }
        leave({}, Date.now() - BOOT_ORDERS_MAX_AGE_MS - 1);
        expect(await takeBootOrders(want)).toBeNull();
        leave({}, Date.now(), 204);
        expect(await takeBootOrders(want)).toBeNull();
        expect(H.reported).toEqual([]);
    });

    it("is refused and reported when its shape is wrong", async () => {
        leave({ rows: [{ id: 1 }] });
        expect(await takeBootOrders(want)).toBeNull();
        expect(H.reported).toHaveLength(1);
    });
});

describe("asking for it from the page head", () => {
    /** The filters sent to /api/boot/orders when `url` opens, or null when it is not asked for. */
    function asked(url: string): unknown {
        const requests: string[] = [];
        const fetch = (input: string) => { requests.push(input); return Promise.resolve(new Response("{}")); };
        new Function("window", "location", "fetch", BOOT_SCRIPT)({}, new URL(url), fetch);
        const request = requests.find((r) => r.startsWith("/api/boot/orders"));
        return request ? JSON.parse(new URL(request, url).searchParams.get("filters") ?? "null") : null;
    }
    const ORDERS = "https://app.example/orders";
    const today = baghdadDayKey();
    const book = (user: string, from: string, to: string) => `orders-book:${user}:t-1:${windowCacheKey(windowFromDateFilter(from, to))}`;

    it("sends each user's saved dates, on /orders alone", () => {
        localStorage.setItem("schneiders_prefs_u-1_orderFilters", JSON.stringify({ status: "new", dateFrom: "2026-12-20", dateTo: "2026-12-21" }));
        expect(asked(ORDERS)).toEqual([["u-1", "2026-12-20", "2026-12-21"]]);
        expect(asked("https://app.example/dashboard")).toBeNull();
        expect(asked(`${ORDERS}?status=new`)).toBeNull();
    });

    it("is not asked for while this device holds a fresh copy of the same list", () => {
        expect(asked(ORDERS)).toEqual([]);
        localStorage.setItem(BOOK_INDEX_KEY, JSON.stringify({ [book("u-1", today, today)]: Date.now() }));
        expect(asked(ORDERS)).toBeNull();
        // Yesterday's copy, or another window's, is not that list.
        localStorage.setItem(BOOK_INDEX_KEY, JSON.stringify({ [book("u-1", today, today)]: Date.now() - 25 * 3600_000 }));
        expect(asked(ORDERS)).toEqual([]);
        localStorage.setItem(BOOK_INDEX_KEY, JSON.stringify({ [book("u-1", "2026-12-01", "2026-12-01")]: Date.now() }));
        expect(asked(ORDERS)).toEqual([]);
    });
});
