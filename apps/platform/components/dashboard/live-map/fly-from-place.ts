import { isStill } from "@/components/orders/flight/card-on-page";
import { EASE_MOVE, EASE_OUT, MOTION } from "@scheniders/ui/motion";

/** Where an order sets off, on the screen. */
export interface TakeOff {
    /** Its governorate; null for an order without one. */
    place: { x: number; y: number } | null;
    /** The name stays inside this. */
    bounds: DOMRect;
}

const bezier = (curve: readonly number[]) => `cubic-bezier(${curve.join(", ")})`;
/** The name stands over its governorate long enough to be read. */
const READ_MS = 460;
const FLY_MS = MOTION.spread * 1000;
/** Up first, then down onto the pile: a toss, not a slide. */
const TOSS = "cubic-bezier(0.5, -0.35, 0.3, 1)";
const TAG = { height: 28, side: 12, above: 14, edge: 10 };

/**
 * An order comes out of its governorate: first only a paper tag with the name
 * over the place, which then takes off and opens into the order's card as it
 * reaches the pile. One element all the way: the tag is a window cut in the
 * card. Without a place it drops onto the pile from above.
 */
export function flyFromPlace(
    card: HTMLElement,
    { place, bounds, tag, words, onOff, onDown }: TakeOff & {
        /** The governorate's name in the middle of the card, seen only on the way, and what the card says at rest. */
        tag: HTMLElement | null;
        words: HTMLElement;
        onOff: () => void;
        onDown: () => void;
    },
): (() => void) | undefined {
    if (isStill()) {
        onDown();
        return;
    }
    const box = card.getBoundingClientRect();
    if (!place || !tag) {
        const drop = card.animate({ translate: ["0 -28px", "0 0"], opacity: [0, 1] }, { duration: MOTION.slow * 1000, easing: bezier(EASE_OUT) });
        drop.onfinish = onDown;
        onOff();
        return () => drop.cancel();
    }

    const width = tag.offsetWidth + 2 * TAG.side;
    const within = (at: number, from: number, to: number) => Math.min(Math.max(at, from), to);
    const x = within(place.x, bounds.left + TAG.edge + width / 2, bounds.right - TAG.edge - width / 2);
    const y = Math.max(place.y - TAG.above - TAG.height / 2, bounds.top + TAG.edge + TAG.height / 2);
    const far = { x: Math.round(x - (box.left + box.width / 2)), y: Math.round(y - (box.top + box.height / 2)) };

    const closed = `inset(${(box.height - TAG.height) / 2}px ${(box.width - width) / 2}px round ${TAG.height / 2}px)`;
    const open = `inset(0px 0px round ${getComputedStyle(card).borderTopLeftRadius})`;
    const flight = { duration: FLY_MS, delay: READ_MS, fill: "backwards" } as const;

    const pop = card.animate({ opacity: [0, 1], scale: [0.6, 1] }, { duration: MOTION.base * 1000, endDelay: READ_MS - MOTION.base * 1000, easing: bezier(EASE_OUT) });
    const across = card.animate({ translate: [`${far.x}px 0px`, "0px 0px"] }, { ...flight, easing: bezier(EASE_MOVE) });
    const running = [
        pop,
        across,
        card.animate({ translate: [`0px ${far.y}px`, "0px 0px"] }, { ...flight, easing: TOSS, composite: "add" }),
        card.animate({ clipPath: [closed, closed, open], offset: [0, 0.25, 1] }, { ...flight, easing: bezier(EASE_MOVE) }),
        tag.animate({ opacity: [1, 1, 0], offset: [0, 0.4, 0.65] }, flight),
        words.animate({ opacity: [0, 0, 1], offset: [0, 0.55, 0.9] }, flight),
    ];
    pop.onfinish = onOff;
    across.onfinish = onDown;
    return () => running.forEach((animation) => animation.cancel());
}
