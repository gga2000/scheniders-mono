/** The card of an order where the orders list draws it now (a virtual list keeps only the rows near the screen). */
export function findCard(orderId: string): HTMLElement | null {
    const id = CSS.escape(orderId);
    // A row of the grid holds several cards and names them all.
    const row = document.querySelector<HTMLElement>(`[data-order-grid~="${id}"]`);
    if (!row) return document.querySelector<HTMLElement>(`[data-order-row="${id}"]`);
    const card = row.firstElementChild?.children[row.dataset.orderGrid?.split(" ").indexOf(orderId) ?? -1];
    return card instanceof HTMLElement ? card : null;
}

/** Where the card is, or null when none of it is in view. */
export function placeOf(card: HTMLElement): DOMRect | null {
    const place = card.getBoundingClientRect();
    return place.width === 0 || place.bottom < 0 || place.top > innerHeight ? null : place;
}

const MARKS = ["data-order-row", "data-order-grid", "data-order-window", "data-index", "data-row-new", "data-testid", "id", "role"];

/** A picture of an element to move around: it carries no name that a script, a test or a screen reader would find it by. */
export function pictureOf(element: HTMLElement): HTMLElement {
    const copy = element.cloneNode(true) as HTMLElement;
    for (const mark of MARKS) {
        copy.removeAttribute(mark);
        copy.querySelectorAll(`[${mark}]`).forEach((child) => child.removeAttribute(mark));
    }
    copy.style.transform = "none";
    return copy;
}

/** A layer over the page for pictures: nothing in it can be pressed, focused or read out. */
export function pictureLayer(name: string, zIndex: number): HTMLElement {
    const layer = document.createElement("div");
    layer.setAttribute("aria-hidden", "true");
    layer.inert = true;
    layer.setAttribute(name, "");
    layer.style.cssText = `position:fixed;inset:0;z-index:${zIndex};pointer-events:none;overflow:hidden`;
    document.body.append(layer);
    return layer;
}

/** No motion: asked for by the person, or nobody is looking. */
export function isStill(): boolean {
    return document.hidden || typeof document.body.animate !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
