import { describe, expect, it } from "vitest";
import { STUCK_ORDERS_HREF } from "@/lib/orders/stuck-in-transit";
import { homeNeeds } from "./home-needs";

const counts = (over: Record<string, number>) => ({ new: 0, contacted: 0, confirmed: 0, rejected: 0, ...over });

describe("what waits on a phone's Home", () => {
    it("is in the order it is best done, each with the orders it counts", () => {
        const needs = homeNeeds(counts({ new: 4, contacted: 2, confirmed: 1, delivered: 9 }), 3);
        expect(needs.map(({ id, count }) => [id, count])).toEqual([["new", 4], ["contacted", 2], ["confirmed", 1], ["stuck", 3]]);
        expect(needs[2].href).toMatch(/^\/orders\?.*confirmed/);
        expect(needs[3].href).toBe(STUCK_ORDERS_HREF);
    });

    it("leaves out what has nothing waiting", () => {
        expect(homeNeeds(counts({ confirmed: 1 }), 0).map(({ id }) => id)).toEqual(["confirmed"]);
        expect(homeNeeds(counts({}), 0)).toEqual([]);
    });
});
