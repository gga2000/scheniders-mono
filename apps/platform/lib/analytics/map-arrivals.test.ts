// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { arrivalsSince, readMapSeen, rememberMapSeen, seenAfter, type MapOrder } from "./map-arrivals";

const at = (minute: number) => new Date(Date.UTC(2026, 11, 25, 9, minute)).toISOString();
const order = (id: string, minute: number, code: string | null = "BGD", more: Partial<MapOrder> = {}): MapOrder => ({
    id,
    created_at: at(minute),
    customer_name: "سارة",
    governorate_code: code,
    validated_governorate_code: null,
    ...more,
});

describe("orders since the last look, by governorate", () => {
    it("gives each governorate one arrival with its orders, newest first", () => {
        const newest = [order("d", 40, "BAS"), order("c", 30, "BGD"), order("b", 20, "BAS"), order("a", 10, "BGD")];
        expect(arrivalsSince(newest, Date.parse(at(0))).map((a) => [a.code, a.orders.map((o) => o.id)])).toEqual([
            ["BGD", ["c", "a"]],
            ["BAS", ["d", "b"]],
        ]);
    });

    it("ends with the governorate that holds the newest order, whatever order they were read in", () => {
        const newest = [order("a", 10, "MOS"), order("c", 30, "BAS"), order("b", 20, "BGD")];
        expect(arrivalsSince(newest, 0).map((a) => a.code)).toEqual(["MOS", "BGD", "BAS"]);
    });

    it("leaves out what was already on the map, to the instant", () => {
        const newest = [order("new", 11), order("seen", 10)];
        expect(arrivalsSince(newest, Date.parse(at(10))).flatMap((a) => a.orders.map((o) => o.id))).toEqual(["new"]);
        expect(arrivalsSince(newest, seenAfter(newest))).toEqual([]);
    });

    it("takes the checked governorate before the typed one, and keeps orders without any", () => {
        const newest = [order("x", 12, null), order("y", 11, "BGD", { validated_governorate_code: "NJF" })];
        expect(arrivalsSince(newest, 0).map((a) => a.code)).toEqual(["NJF", null]);
    });
});

describe("what this device's map has shown", () => {
    afterEach(() => {
        window.localStorage.clear();
        vi.restoreAllMocks();
    });

    it("is kept for each shop, and is nothing on a new device", () => {
        expect(readMapSeen("shop-1")).toBeNull();
        rememberMapSeen("shop-1", 1700);
        expect(readMapSeen("shop-1")).toBe(1700);
        expect(readMapSeen("shop-2")).toBeNull();
    });

    it("is nothing when the browser holds no storage or something else", () => {
        window.localStorage.setItem("fermiMapSeen:shop-1", "soon");
        expect(readMapSeen("shop-1")).toBeNull();
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("blocked");
        });
        expect(readMapSeen("shop-1")).toBeNull();
    });
});
