import type { QuickFindEntry } from "@/lib/quick-find";
import type { OrderStatusKey } from "@/lib/order-status-labels";

/** One flat colour of Fermi's picture palette, with what is written on it. `mark` is the one thing to notice. */
export interface Field {
    sky: string;
    ink: string;
    mark: string;
}

const RED: Field = { sky: "#d91f36", ink: "#ffffff", mark: "#ffd29a" };
const INK: Field = { sky: "#1d1715", ink: "#ffffff", mark: "#ffd29a" };
const BURGUNDY: Field = { sky: "#6a2a35", ink: "#ffffff", mark: "#ffd29a" };
const SAND: Field = { sky: "#e8cfa6", ink: "#1d1715", mark: "#c9252f" };
const GOLD: Field = { sky: "#ffd29a", ink: "#1d1715", mark: "#c9252f" };

/** No colour of its own: an order whose status is not known yet. Sand would say it was cancelled. */
export const UNKNOWN_FIELD: Field = { sky: "var(--background)", ink: "var(--foreground)", mark: "#c9252f" };

/** The usual way of an order, from the shop's hands to the customer's. */
export const ORDER_ROAD = ["new", "confirmed", "in_transit", "delivered"] as const satisfies readonly OrderStatusKey[];

/** How far along that way a status is, or null when the order left it (cancelled, coming back, on hold). */
export function roadStep(status: string): number | null {
    switch (status) {
        case "new":
        case "contacted":
        case "no_response": return 0;
        case "confirmed": return 1;
        case "in_transit": return 2;
        case "delivered":
        case "completed": return 3;
        default: return null;
    }
}

/** Red still needs the shop, black is with the courier, burgundy is a sale made, sand has left the road. */
export function statusField(status: string): Field {
    return [RED, RED, INK, BURGUNDY][roadStep(status) ?? -1] ?? SAND;
}

/** A customer keeps one colour everywhere in the search. */
export function personField(phone: string): Field {
    const all = [RED, GOLD, BURGUNDY, SAND];
    let sum = 0;
    for (const digit of phone) sum = (sum * 31 + digit.charCodeAt(0)) % 9973;
    return all[sum % all.length];
}

const PAGE_FIELDS: Readonly<Record<string, Field>> = {
    orders: RED, printing: INK, products: GOLD, customers: BURGUNDY, finances: SAND, offers: RED, returns: SAND, reports: GOLD, store: BURGUNDY, ads: GOLD,
};

export function placeField(entry: QuickFindEntry): Field {
    if (entry.command?.do === "status") return statusField(entry.command.status);
    if (entry.kind === "action") return RED;
    return PAGE_FIELDS[entry.href.split(/[/?]/)[1] ?? ""] ?? INK;
}

/** The letter that stands for a customer where there is no photo. */
export const initialOf = (name: string) => Array.from(name.trim())[0] ?? "؟";
