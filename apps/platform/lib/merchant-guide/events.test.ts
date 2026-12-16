import { describe, expect, it } from "vitest";
import { missingGuideEvents, reachedGuideEvents, type GuideReachInput } from "./events";

const fresh: GuideReachInput = { storyShowing: false, storyAnswered: false, welcomed: false, status: null, finished: false, doneSeen: false };

describe("reachedGuideEvents", () => {
    it("records nothing before the guide shows anything", () => {
        expect(reachedGuideEvents(fresh)).toEqual([]);
    });

    it("records the two-days card when it is on screen, and its answer once given", () => {
        expect(reachedGuideEvents({ ...fresh, storyShowing: true })).toEqual(["story_seen"]);
        expect(reachedGuideEvents({ ...fresh, storyAnswered: true })).toEqual(["story_seen", "story_done"]);
    });

    it("does not count shop steps before the welcome was answered", () => {
        const status = { shop: true, product: true, open: true };
        expect(reachedGuideEvents({ ...fresh, status })).toEqual([]);
    });

    it("records each basics step the real shop has, in the guide's order", () => {
        const status = { shop: true, product: true, open: false };
        expect(reachedGuideEvents({ ...fresh, storyAnswered: true, welcomed: true, status })).toEqual([
            "story_seen",
            "story_done",
            "welcome_done",
            "shop_done",
            "product_done",
        ]);
    });

    it("records the end of the basics and the closed card", () => {
        expect(reachedGuideEvents({ ...fresh, welcomed: true, finished: true, doneSeen: true })).toEqual([
            "welcome_done",
            "basics_done",
            "done_card_closed",
        ]);
    });
});

describe("missingGuideEvents", () => {
    it("keeps only what is not on record", () => {
        expect(missingGuideEvents(["story_seen", "welcome_done"], ["story_seen"])).toEqual(["welcome_done"]);
        expect(missingGuideEvents(["story_seen"], ["story_seen", "something_old"])).toEqual([]);
    });
});
