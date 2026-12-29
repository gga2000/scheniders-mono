// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readMapSeen, rememberMapSeen, type MapOrder } from "@/lib/analytics/map-arrivals";
import { useMapArrivals } from "./use-map-arrivals";

const NOON = Date.UTC(2026, 11, 25, 9);
const order = (id: string, minute: number, code: string | null): MapOrder => ({
    id,
    created_at: new Date(NOON + minute * 60_000).toISOString(),
    customer_name: null,
    governorate_code: code,
    validated_governorate_code: null,
});
const old = order("old", 0, "BGD");
const fromBasra = order("basra", 5, "BAS");
const fromMosul = order("mosul", 9, "MOS");

let less = false;
const shop = (more: Partial<Parameters<typeof useMapArrivals<string>>[0]> = {}) => ({
    tenantId: "shop-1",
    period: "7d",
    from: null,
    facts: "week",
    newest: [fromMosul, fromBasra, old] as readonly MapOrder[] | undefined,
    settled: true,
    looking: true,
    ...more,
});
const watch = (first: ReturnType<typeof shop>) => renderHook((props: ReturnType<typeof shop>) => useMapArrivals(props), { initialProps: first });
const stages = (hook: ReturnType<typeof watch>) => hook.result.current.arrivals.map(({ code, stage }) => `${code} ${stage}`);
const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
    less = false;
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", () => ({ matches: less }));
    rememberMapSeen("shop-1", Date.parse(old.created_at));
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    window.localStorage.clear();
});

describe("the orders since the last look", () => {
    it("light their governorates one after the other, the newest last", () => {
        const hook = watch(shop());
        expect(stages(hook)).toEqual(["BAS waiting", "MOS waiting"]);
        pass(420);
        expect(stages(hook)).toEqual(["BAS lit", "MOS waiting"]);
        pass(760);
        expect(stages(hook)).toEqual(["BAS lit", "MOS lit"]);
        act(() => hook.result.current.moveTo("basra", "landed"));
        act(() => hook.result.current.forget("basra"));
        expect(stages(hook)).toEqual(["MOS lit"]);
    });

    it("wait while nobody looks, and stay new until somebody does", () => {
        const hook = watch(shop({ looking: false }));
        pass(60_000);
        expect(stages(hook)).toEqual(["BAS waiting", "MOS waiting"]);
        expect(readMapSeen("shop-1")).toBe(Date.parse(old.created_at));
        hook.rerender(shop());
        expect(readMapSeen("shop-1")).toBe(Date.parse(fromMosul.created_at));
        pass(420);
        expect(stages(hook)).toEqual(["BAS lit", "MOS waiting"]);
    });

    it("climb into the number, unless it was being read before they were known", () => {
        const ahead = watch(shop({ newest: undefined, settled: false, looking: false }));
        ahead.rerender(shop({ looking: false }));
        expect(ahead.result.current.arrivals.map((arrival) => arrival.counted)).toEqual([false, false]);
        const read = watch(shop({ newest: undefined, settled: false }));
        read.rerender(shop());
        expect(read.result.current.arrivals.map((arrival) => arrival.counted)).toEqual([true, true]);
    });

    it("are none on a device that never showed the map", () => {
        window.localStorage.clear();
        const hook = watch(shop());
        expect(stages(hook)).toEqual([]);
        expect(readMapSeen("shop-1")).toBe(Date.parse(fromMosul.created_at));
    });

    it("are simply there for people who want less motion", () => {
        less = true;
        expect(stages(watch(shop()))).toEqual([]);
    });

    it("leave out the ones from before the period the card counts", () => {
        expect(stages(watch(shop({ from: Date.parse(fromMosul.created_at) })))).toEqual(["MOS waiting"]);
    });
});

describe("while the map stands there", () => {
    it("lights the order that just came, once both reads have it", () => {
        const hook = watch(shop({ newest: [old] }));
        expect(stages(hook)).toEqual([]);
        hook.rerender(shop({ newest: [old], facts: "week and one", settled: false }));
        expect(hook.result.current.facts).toBe("week");
        hook.rerender(shop({ newest: [fromBasra, old], facts: "week and one" }));
        expect(hook.result.current.facts).toBe("week and one");
        expect(stages(hook)).toEqual(["BAS waiting"]);
    });

    it("shows another period at once, and lights nothing twice", () => {
        const hook = watch(shop());
        pass(420);
        hook.rerender(shop({ period: "today", facts: "today", settled: false }));
        expect(hook.result.current.facts).toBe("today");
        hook.rerender(shop({ period: "today", facts: "today" }));
        expect(stages(hook)).toEqual([]);
    });
});
