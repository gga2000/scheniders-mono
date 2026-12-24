/**
 * The setup guide's quiet record: which steps a person has reached. Each is
 * written once, the first time (table merchant_guide_events), so the team
 * can see where new shops stop. Nothing here is shown to the merchant.
 */
import type { FoundationStatus } from "./foundation";

export const GUIDE_EVENTS = [
    "story_seen",
    "story_done",
    "welcome_done",
    "shop_done",
    "product_done",
    "open_done",
    "basics_done",
    "done_card_closed",
    // The daily steps of the trial (daily.ts), written as each is finished.
    "day_order_done",
    "day_products_done",
    "day_delivery_done",
    "day_share_done",
    "day_ring_done",
    "day_look_done",
] as const;
export type GuideEvent = (typeof GUIDE_EVENTS)[number];

export interface GuideReachInput {
    /** The intro film is on screen now. */
    storyShowing: boolean;
    /** «كم طلب يجيك باليوم؟» was answered, now or on an earlier visit. */
    storyAnswered: boolean;
    /** The welcome questions were answered. */
    welcomed: boolean;
    /** The real shop, read live; null while it is not loaded. */
    status: FoundationStatus | null;
    /** The basics were finished (foundation_done_at). */
    finished: boolean;
    /** The "basics done" card was closed (done_seen_at). */
    doneSeen: boolean;
}

/** Every step this person has reached so far, in the order of the guide. */
export function reachedGuideEvents(input: GuideReachInput): GuideEvent[] {
    const reached = new Set<GuideEvent>();
    if (input.storyShowing || input.storyAnswered) reached.add("story_seen");
    if (input.storyAnswered) reached.add("story_done");
    if (input.welcomed) {
        reached.add("welcome_done");
        // A step counts once the person is in the guide: a shop that was
        // complete before the guide ever opened is not a guide result.
        if (input.status?.shop) reached.add("shop_done");
        if (input.status?.product) reached.add("product_done");
        if (input.status?.open) reached.add("open_done");
    }
    if (input.finished) reached.add("basics_done");
    if (input.doneSeen) reached.add("done_card_closed");
    return GUIDE_EVENTS.filter((event) => reached.has(event));
}

/** The reached steps that are not on record yet. */
export function missingGuideEvents(reached: readonly GuideEvent[], recorded: readonly string[]): GuideEvent[] {
    return reached.filter((event) => !recorded.includes(event));
}
