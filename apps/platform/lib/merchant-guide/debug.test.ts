import { describe, expect, it } from "vitest";
import { formatTook, guideStage, guideStageLabel, stepTimes, type GuideStageInput } from "./debug";

const welcomed = { welcomed: true, logoLater: false, lookPicked: true, foundationDoneAt: null, doneSeenAt: null };
const base: GuideStageInput = {
    signedIn: true,
    isAdmin: true,
    hiddenHere: false,
    progressLoaded: true,
    progress: welcomed,
    status: { shop: false, product: false, open: false },
};

describe("guide checking panel: where the shop stands", () => {
    it("follows the guide's own order: film, then the three basics, then the finished card, then the rest", () => {
        expect(guideStage({ ...base, progress: null }).kind).toBe("intro");
        expect(guideStage({ ...base, progress: { ...welcomed, welcomed: false } }).kind).toBe("intro");
        expect(guideStage(base)).toEqual({ kind: "step", step: "shop", index: 1 });
        expect(guideStage({ ...base, status: { shop: true, product: false, open: false } })).toEqual({ kind: "step", step: "product", index: 2 });
        expect(guideStage({ ...base, status: { shop: true, product: true, open: false } })).toEqual({ kind: "step", step: "open", index: 3 });
        expect(guideStage({ ...base, status: { shop: true, product: true, open: true } }).kind).toBe("saving");
        expect(guideStage({ ...base, progress: { ...welcomed, foundationDoneAt: "2026-12-16T05:00:00Z" } }).kind).toBe("done_card");
        expect(guideStage({ ...base, progress: { ...welcomed, foundationDoneAt: "x", doneSeenAt: "y" } }).kind).toBe("after_basics");
    });

    it("shows the look card right after the logo, until a look is picked or kept, and never once the shop is open", () => {
        const fresh = { ...base, progress: { ...welcomed, lookPicked: false } };
        expect(guideStage({ ...fresh, status: { shop: false, product: false, open: false } })).toEqual({ kind: "step", step: "shop", index: 1 });
        expect(guideStage({ ...fresh, status: { shop: true, product: false, open: false } }).kind).toBe("look_card");
        expect(guideStage({ ...fresh, progress: { ...welcomed, lookPicked: false, logoLater: true }, status: { shop: false, product: true, open: false } })).toEqual({
            kind: "step",
            step: "shop",
            index: 1,
        });
        expect(guideStage({ ...fresh, status: { shop: true, product: true, open: false } }).kind).toBe("look_card");
        expect(guideStage({ ...fresh, status: { shop: true, product: true, open: true } }).kind).toBe("saving");
        expect(guideStageLabel({ kind: "look_card" })).toBe("The look card right after the logo: three looks for the trade");
    });

    it("says when the guide is not shown here, and why", () => {
        expect(guideStage({ ...base, signedIn: false }).kind).toBe("signed_out");
        expect(guideStage({ ...base, isAdmin: false }).kind).toBe("staff");
        expect(guideStage({ ...base, hiddenHere: true }).kind).toBe("hidden");
        expect(guideStage({ ...base, progressLoaded: false }).kind).toBe("loading");
    });

    it("names the step in plain words", () => {
        expect(guideStageLabel({ kind: "step", step: "product", index: 2 })).toBe("Basics step 2 of 3: First product (photo, price, stock)");
    });

    it("times each reached step from the one before it, and leaves the ones ahead empty", () => {
        const steps = stepTimes([
            { event: "story_seen", created_at: "2026-12-16T05:00:00Z" },
            { event: "story_done", created_at: "2026-12-16T05:00:40Z" },
            { event: "welcome_done", created_at: "2026-12-16T05:02:10Z" },
        ]);
        expect(steps.map((s) => s.event)).toEqual([
            "story_seen",
            "story_done",
            "welcome_done",
            "shop_done",
            "product_done",
            "open_done",
            "basics_done",
            "done_card_closed",
            "day_order_done",
            "day_products_done",
            "day_delivery_done",
            "day_share_done",
            "day_ring_done",
            "day_look_done",
        ]);
        expect(steps[0].tookMs).toBeNull();
        expect(steps[1].tookMs).toBe(40_000);
        expect(steps[2].tookMs).toBe(90_000);
        expect(steps[3]).toEqual({ event: "shop_done", at: null, tookMs: null });
    });

    it("writes durations short", () => {
        expect(formatTook(35_000)).toBe("35s");
        expect(formatTook(95_000)).toBe("1m 35s");
        expect(formatTook(3_900_000)).toBe("1h 05m");
    });
});
