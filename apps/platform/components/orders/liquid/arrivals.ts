// The way in for a new order that is to be shown arriving, on whatever page the
// merchant is. The moves are in arrive.ts, which comes with the liquid.

import { liquidNow } from "./loaded";
import type { NewOrder, Teller } from "./new-order";

let missed: { orders: NewOrder[]; teller: Teller } | null = null;

/** Shows the order arriving. False when this page or device cannot, so that it has to be told another way. */
export function showArrival(order: NewOrder, teller: Teller): boolean {
    const { screen } = document.documentElement.dataset;
    // The wall lights up for each order itself, without its money: the whole shop sees it.
    if (screen === "wall") {
        teller.landed(1);
        return true;
    }
    const liquid = liquidNow();
    // The till and its customer screen are for the customer at the counter.
    if (!liquid || screen === "till") return false;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    if (document.hidden) {
        if (!missed) document.addEventListener("visibilitychange", showMissed, { once: true });
        missed = { orders: [...(missed?.orders ?? []), order], teller };
        return true;
    }
    liquid.arrive([order], teller, listTakesNewOrders());
    return true;
}

/** Back at a tab that was not looked at: the orders of meanwhile come in together. */
function showMissed(): void {
    if (missed) liquidNow()?.arrive(missed.orders, missed.teller, false);
    missed = null;
}

/** Whether the page shows an orders list, open on a status that a new order has. */
function listTakesNewOrders(): boolean {
    const isOpen = (chip: string) => document.querySelector(`[data-chip="${chip}"][aria-pressed="true"]`) !== null;
    return document.querySelector("[data-order-row]") !== null && (isOpen("all") || isOpen("new"));
}
