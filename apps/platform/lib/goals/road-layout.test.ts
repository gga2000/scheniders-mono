import { describe, expect, it } from "vitest";
import { layoutRoad, ROAD_H, ROAD_W, SHOPS } from "./road-layout";

describe("layoutRoad", () => {
    it.each([0, 1, 3, 6, 7])("stage %i: seven shops from left to right, each higher, bigger and clear of the last", (stage) => {
        const { shops } = layoutRoad(stage, 0.4);
        const half = SHOPS.map((shop) => shop.half * shop.scale);
        expect(shops).toHaveLength(7);
        expect(shops[0].x - half[0]).toBeGreaterThan(0);
        expect(shops[6].x + half[6]).toBeLessThan(ROAD_W - 20);
        shops.slice(1).forEach((shop, i) => {
            expect(shop.x - half[i + 1]).toBeGreaterThan(shops[i].x + half[i]);
            expect(shop.y).toBeLessThan(shops[i].y);
            expect(shop.scale).toBeGreaterThan(shops[i].scale);
        });
        expect(shops[0].y).toBeLessThan(ROAD_H);
    });

    it("puts the shop on the climb after its stage, further along the more it has delivered", () => {
        const near = layoutRoad(3, 0.1).now;
        const far = layoutRoad(3, 0.9).now;
        const { shops } = layoutRoad(3, 0.5);
        if (!near || !far) throw new Error("a shop on its way stands somewhere");
        expect(near.x).toBeGreaterThan(shops[2].x);
        expect(far.x).toBeGreaterThan(near.x);
        expect(far.x).toBeLessThan(shops[3].x);
        expect(far.y).toBeLessThan(near.y);
        // Its words stand clear of the climb: above the ground it leads to.
        expect(near.top).toBe(shops[3].y);
    });

    it("keeps its dot off the two shops at the very start and end of a climb", () => {
        expect(layoutRoad(3, 0).now).toEqual(layoutRoad(3, 0.1).now);
        expect(layoutRoad(3, 1).now).toEqual(layoutRoad(3, 0.9).now);
    });

    it("has no way ahead at the last stage, and none before the first", () => {
        expect(layoutRoad(7, 1).now).toBeNull();
        expect(layoutRoad(0, 0).now).toBeNull();
    });
});
