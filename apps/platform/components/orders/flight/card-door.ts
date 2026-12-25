// A card closes into the tag that leaves it, and opens out of the tag that
// comes back to it. In between, the status's colour covers it, so no cut-off
// words show at the edges of the small shape.

import { getStatusBadgeStyle } from "@/lib/order-format-utils";
import { cn } from "@/lib/utils";
import type { OrderStatus } from "@/types/order";
import type { Point } from "./status-tag";

const CARD_RADIUS = 20;
/** A card's shadow and its ring stand outside it. */
const RIM = 24;

interface Shape {
    centre: Point;
    width: number;
    height: number;
}

/** The part of `place` that the tag covers. */
function shutTo(tag: Shape, place: DOMRect): string {
    const left = tag.centre.x - place.left - tag.width / 2;
    const top = tag.centre.y - place.top - tag.height / 2;
    return `inset(${top}px ${place.width - left - tag.width}px ${place.height - top - tag.height}px ${left}px round ${tag.height / 2}px)`;
}

function boxAt(place: DOMRect): HTMLElement {
    const box = document.createElement("div");
    box.style.cssText = `position:absolute;left:${place.left}px;top:${place.top}px;width:${place.width}px;height:${place.height}px`;
    return box;
}

function colourOf(status: OrderStatus): HTMLElement {
    const colour = document.createElement("div");
    colour.className = cn(getStatusBadgeStyle(status), "border-0 ring-0 shadow-none");
    colour.style.cssText = `position:absolute;inset:0;border-radius:${CARD_RADIUS}px`;
    return colour;
}

/** The first third of a flight: a copy of the card takes the colour and closes around the place where the tag forms. */
export function closeCard(layer: HTMLElement, card: { copy: HTMLElement; place: DOMRect }, status: OrderStatus, tag: Shape, ms: number): void {
    const box = boxAt(card.place);
    const colour = colourOf(status);
    box.append(card.copy, colour);
    layer.prepend(box);

    const shut = shutTo(tag, card.place);
    box.animate(
        [
            { clipPath: `inset(0px 0px 0px 0px round ${CARD_RADIUS}px)`, opacity: 1, easing: "cubic-bezier(.6,0,.15,1)" },
            { clipPath: shut, opacity: 1, offset: 0.32 },
            { clipPath: shut, opacity: 0, offset: 0.36 },
            { clipPath: shut, opacity: 0 },
        ],
        { duration: ms, fill: "both" },
    );
    colour.animate([{ opacity: 0 }, { opacity: 1, offset: 0.11 }, { opacity: 1 }], { duration: ms, fill: "both" });
}

/** The end of a flight home, from `delay` on: the real card is uncovered from the tag outwards. */
export function openCard(
    layer: HTMLElement,
    card: { element: HTMLElement; place: DOMRect; hidden: boolean },
    status: OrderStatus,
    tag: Shape,
    { delay, ms }: { delay: number; ms: number },
): void {
    const box = boxAt(card.place);
    const colour = colourOf(status);
    box.append(colour);
    layer.prepend(box);

    const opening = { clipPath: [shutTo(tag, card.place), `inset(${-RIM}px ${-RIM}px ${-RIM}px ${-RIM}px round ${CARD_RADIUS + RIM}px)`] };
    const timing: KeyframeAnimationOptions = { delay, duration: ms, easing: "cubic-bezier(.3,.7,.2,1)", fill: "both" };
    box.animate(opening, timing);
    box.animate([{ opacity: 0 }, { opacity: 1 }], { delay, duration: 1, fill: "both" });
    colour.animate([{ opacity: 1 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { delay, duration: ms, easing: "ease-out", fill: "both" });
    if (card.hidden) {
        // Until the tag is there the list keeps the card's place empty.
        const { element } = card;
        element.animate([{ opacity: 0 }, { opacity: 0 }], { duration: delay });
        element.animate(opening, { ...timing, fill: "backwards" });
    }
}
