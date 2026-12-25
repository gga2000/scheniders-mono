import { expect, it } from "vitest";
import type { ShopRecords } from "./records";
import type { ShopRoad } from "./shop-road";
import { storyFacts } from "./story-facts";

const records: ShopRecords = {
    until: "2026-12-23", since: "2026-10-01", from: "2026-10-01", days: [],
    hour: { day: "2026-12-02", hour: 21, orders: 14, hours: [] }, day: { day: "2026-12-05", orders: 58 }, week: null, month: { day: "2026-11-01", orders: 612 },
};
const road = (reached: number): ShopRoad => ({
    delivered: 130,
    stages: [1, 25, 100, 500, 1_000, 5_000, 10_000].map((at, i) => ({ at, reached_at: i < reached ? "2026-12-01T10:00:00Z" : null, noticed_at: null })),
});

it("tells the stage first, by the deliveries that made it, then the records there are", () => {
    expect(storyFacts(records, road(3))).toEqual([
        { id: "stage", number: 100 }, { id: "day", number: 58 }, { id: "hour", number: 14 }, { id: "month", number: 612 },
    ]);
});

it("leaves out what a shop does not have yet", () => {
    expect(storyFacts(null, road(1))).toEqual([{ id: "stage", number: 1 }]);
    expect(storyFacts(records, road(0)).map(({ id }) => id)).toEqual(["day", "hour", "month"]);
    expect(storyFacts(null, null)).toEqual([]);
});
