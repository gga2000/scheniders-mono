import { describe, expect, it } from "vitest";
import { translations } from "@/lib/i18n";
import { GUIDE_LINES } from "./script";
import {
    FIRST_ORDER_LATER_MS,
    FIRST_ORDER_PLACES,
    FIRST_ORDER_STOPS,
    ORDER_WALK,
    orderWalkNameKey,
    dispatchPlace,
    firstOrderDoneCount,
    firstOrderView,
    guideConfirmTarget,
    nextFirstOrderStop,
    storeOrderId,
    storeOrderPlaced,
    withNewerRows,
    type FirstOrderFacts,
    type PracticeOrder,
} from "./first-order";

const fresh: PracticeOrder[] = [
    { id: "a", status: "new", print_count: 0, source: "manual", version: 3 },
    { id: "b", status: "new", print_count: 0, source: "manual", version: 3 },
    { id: "c", status: "no_response", print_count: null, source: "manual", version: 3 },
];
const fromStore: PracticeOrder = { id: "s", status: "new", print_count: 0, source: "storefront", version: 1 };
const ordered = [...fresh, fromStore];
const confirmed: PracticeOrder[] = [{ ...fresh[0], status: "confirmed" }, fresh[1], fresh[2], fromStore];
const printed: PracticeOrder[] = [{ ...confirmed[0], print_count: 1 }, fresh[1], fresh[2], fromStore];
const OFF: FirstOrderFacts = { autoSendOn: false };
const ON: FirstOrderFacts = { autoSendOn: true };
const NOW = Date.parse("2026-11-08T20:00:00Z");

describe("nextFirstOrderStop", () => {
    it("walks statuses, store order, confirm, WhatsApp, dispatch in order", () => {
        expect(nextFirstOrderStop({ started_at: "x" }, fresh, OFF)).toBe("statuses");
        expect(nextFirstOrderStop({ seen: ["statuses"] }, fresh, OFF)).toBe("store_order");
        expect(nextFirstOrderStop({ seen: ["statuses"] }, ordered, OFF)).toBe("confirm");
        expect(nextFirstOrderStop({ seen: ["statuses"] }, confirmed, OFF)).toBe("whatsapp");
        expect(nextFirstOrderStop({ seen: ["statuses", "whatsapp"] }, confirmed, OFF)).toBe("dispatch");
        expect(nextFirstOrderStop({ seen: ["statuses", "whatsapp"] }, printed, OFF)).toBeNull();
    });

    // Ali, 17 Dec: linking a delivery company is a later step («التوصيل» in
    // «دليلك»), never part of the first order.
    it("never asks who delivers", () => {
        expect(FIRST_ORDER_STOPS).toEqual(["statuses", "store_order", "confirm", "whatsapp", "dispatch"]);
    });

    it("ticks the store order only for an order from the store, not a practice order", () => {
        expect(storeOrderPlaced(fresh)).toBe(false);
        expect(storeOrderPlaced(ordered)).toBe(true);
        expect(storeOrderId(fresh)).toBeNull();
        expect(storeOrderId(ordered)).toBe("s");
    });

    it("ticks WhatsApp from the shop: auto-send on", () => {
        expect(nextFirstOrderStop({ seen: ["statuses"] }, printed, ON)).toBeNull();
        expect(nextFirstOrderStop({ seen: ["statuses"] }, printed, OFF)).toBe("whatsapp");
    });

    it("never skips an earlier stop because a later one is done", () => {
        expect(nextFirstOrderStop({}, printed, ON)).toBe("statuses");
        expect(firstOrderDoneCount({}, printed, ON)).toBe(4);
        expect(firstOrderDoneCount({}, printed, OFF)).toBe(3);
    });
});

describe("guideConfirmTarget: the order the confirm stop lights", () => {
    it("lights the test order from the merchant's own store, which the stop talks about", () => {
        expect(guideConfirmTarget({ status: "new", is_test: true, source: "storefront" })).toBe(true);
    });

    it("lights a practice order too, and only while it still needs confirming", () => {
        expect(guideConfirmTarget({ status: "contacted", guide_practice: true, is_test: true, source: "manual" })).toBe(true);
        expect(guideConfirmTarget({ status: "confirmed", guide_practice: true, is_test: true, source: "manual" })).toBe(false);
    });

    it("never lights a real order, from the store or not", () => {
        expect(guideConfirmTarget({ status: "new", is_test: false, source: "storefront" })).toBe(false);
        expect(guideConfirmTarget({ status: "new", source: "manual" })).toBe(false);
    });
});

describe("dispatchPlace: where the last stop points", () => {
    it("points at the ship button for Prime, or when no courier was picked", () => {
        expect(dispatchPlace("prime")).toEqual({ selector: '[data-guide="desk-print"]', line: "fo.dispatch" });
        expect(dispatchPlace(undefined)).toEqual({ selector: '[data-guide="desk-print"]', line: "fo.dispatch" });
    });

    it("points at the same ship button for another company (it makes the labels PDF alone), with a line that names no Prime", () => {
        expect(dispatchPlace("other")).toEqual({ selector: '[data-guide="desk-print"]', line: "fo.dispatchOther" });
        expect(GUIDE_LINES["fo.dispatchOther"].ar).not.toMatch(/برايم|Prime/);
    });
});

describe("firstOrderView", () => {
    it("offers only on the Orders page, and a Later waits a day", () => {
        expect(firstOrderView(undefined, null, null, true, NOW)).toEqual({ kind: "offer" });
        expect(firstOrderView(undefined, null, null, false, NOW)).toEqual({ kind: "none" });
        const later = new Date(NOW - 60_000).toISOString();
        expect(firstOrderView({ later_at: later }, null, null, true, NOW)).toEqual({ kind: "none" });
        expect(firstOrderView({ later_at: later }, null, null, true, NOW + FIRST_ORDER_LATER_MS)).toEqual({ kind: "offer" });
    });

    it("shows nothing while the orders or the shop's switches load, then the stop", () => {
        expect(firstOrderView({ started_at: "x" }, null, OFF, true, NOW)).toEqual({ kind: "none" });
        expect(firstOrderView({ started_at: "x" }, fresh, null, true, NOW)).toEqual({ kind: "none" });
        expect(firstOrderView({ started_at: "x" }, fresh, OFF, false, NOW)).toEqual({ kind: "stop", stop: "statuses" });
    });

    it("says when the practice orders ran out before the walk ended, even if the store order is still there", () => {
        expect(firstOrderView({ started_at: "x", seen: ["statuses"] }, [], OFF, true, NOW)).toEqual({ kind: "expired" });
        expect(firstOrderView({ started_at: "x", seen: ["statuses"] }, [fromStore], OFF, true, NOW)).toEqual({ kind: "expired" });
    });

    it("finishes once every stop ticks, and stays quiet after", () => {
        expect(firstOrderView({ started_at: "x", seen: ["statuses"] }, printed, ON, true, NOW)).toEqual({ kind: "finished" });
        expect(firstOrderView({ started_at: "x", done_at: "y" }, printed, ON, true, NOW)).toEqual({ kind: "none" });
    });
});

describe("phase 2 words", () => {
    it("every stop speaks a real line and has its labels in both languages", () => {
        for (const place of Object.values(FIRST_ORDER_PLACES)) {
            expect(GUIDE_LINES).toHaveProperty(place.line);
            for (const locale of ["ar", "en"] as const) {
                expect(translations[locale]).toHaveProperty(place.labelKey);
                expect(translations[locale]).toHaveProperty(place.checkKey);
            }
        }
        // The menu walk to a stop's page lights the sidebar item that opens it.
        for (const place of Object.values(FIRST_ORDER_PLACES)) expect(place.path).toBe(`/${place.menu}`);
        for (const locale of ["ar", "en"] as const) {
            for (const stop of ORDER_WALK) {
                expect(translations[locale]).toHaveProperty([`guide.fo.walk.${stop}`]);
                expect(translations[locale]).toHaveProperty([orderWalkNameKey(stop)]);
                // The last stop has nowhere to go: its button is the card's own Next.
                if (stop !== "completed") expect(translations[locale]).toHaveProperty([`guide.fo.walk.${stop}.go`]);
            }
        }
    });
});

describe("withNewerRows: the stops follow the app's own saved rows", () => {
    const NONE: ReadonlySet<string> = new Set();
    // New-merchant test, 29 Nov: confirming a practice order ticked the stop
    // only about 8 s later, on the guide's next re-read.
    it("takes a status the Orders page holds in a newer version of the row", () => {
        const list = [{ id: "a", status: "confirmed", version: 4, customer_name: "x" }];
        const merged = withNewerRows(ordered, [list], NONE);
        expect(merged[0]).toEqual({ ...fresh[0], status: "confirmed", version: 4 });
        expect(nextFirstOrderStop({ started_at: "x", seen: ["statuses"] }, merged, OFF)).toBe("whatsapp");
    });

    it("never takes a status shown before its save came back (same version)", () => {
        const optimistic = [{ id: "a", status: "confirmed", version: 3 }];
        expect(withNewerRows(ordered, [optimistic], NONE)).toBe(ordered);
    });

    it("never takes the status of an order whose save is still in flight, even at a newer version", () => {
        // Contacted saved (v5), then Confirm pressed: the optimistic row keeps v5.
        const list = [{ id: "a", status: "confirmed", version: 5 }];
        expect(withNewerRows(ordered, [list], new Set(["a"]))).toBe(ordered);
    });

    it("keeps the guide's own copy when it is the newer one", () => {
        const stale = [{ id: "a", status: "new", version: 2 }];
        const polled = [{ ...fresh[0], status: "confirmed", version: 4 }];
        expect(withNewerRows(polled, [stale], NONE)).toBe(polled);
    });

    it("takes a print count from the desk's newer row", () => {
        const desk = [{ id: "a", status: "confirmed", version: 6, print_count: 1 }];
        const merged = withNewerRows(confirmed.map((o, i) => (i === 0 ? { ...o, version: 4 } : o)), [undefined, desk], NONE);
        expect(merged[0].print_count).toBe(1);
    });

    it("a newer Orders page row without a print count never hides the desk's newer one", () => {
        const list = [{ id: "a", status: "confirmed", version: 9 }];
        const desk = [{ id: "a", status: "confirmed", version: 6, print_count: 1 }];
        const merged = withNewerRows(ordered, [list, desk], NONE);
        expect(merged[0]).toMatchObject({ status: "confirmed", print_count: 1, version: 9 });
    });

    it("never brings back a row the guide's read no longer has, and skips rows that aren't orders", () => {
        const list = [{ id: "gone", status: "confirmed", version: 9 }, { id: "a" }, null, "x"];
        expect(withNewerRows(ordered, [list, { not: "an array" }], NONE)).toBe(ordered);
    });
});
