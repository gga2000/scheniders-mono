/**
 * Marks `<html data-screen="…">` while an element is on the page, for styles
 * that must also reach what is drawn outside that element (dialogs, popovers,
 * toasts, the header).
 *
 * Use this, never `html:has(.x)` or `body:has(.x)`: with one of those in any
 * loaded stylesheet the browser re-checks the style of the whole page each time
 * an element is added or removed anywhere, which made scrolling the orders list
 * take over a second per frame on a slow computer (24 Dec 2026).
 */
function screenMark(name: string) {
    return (element: HTMLElement | null) => {
        if (!element) return;
        const root = element.ownerDocument.documentElement;
        root.dataset.screen = name;
        return () => {
            // The next screen may already have put its own name there.
            if (root.dataset.screen === name) delete root.dataset.screen;
        };
    };
}

/** Ref for the desktop orders page (app/orders/orders-dark.css). */
export const markOrdersScreen = screenMark("orders");
/** Ref for the till and its customer screen (toast placement in app/globals.css). */
export const markTillScreen = screenMark("till");
/** Ref for the orders wall, a TV in the shop: no money may show on it (components/orders/liquid/arrivals.ts). */
export const markWallScreen = screenMark("wall");
