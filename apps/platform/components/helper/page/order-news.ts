import type { News } from "@/lib/helper/bimo/page/life";
import { getAgeUrgency } from "@/lib/order-format-utils";
import { ORDER_CHIP_PREDICATES } from "@/lib/orders/order-chips";
import type { Order, OrderStatus } from "@/types/order";

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

/** A change this soon after the merchant pressed something is their own. Sending takes longer: the courier answers first. */
const OWN_CHANGE = 8 * SECOND;
const OWN_SENDING = 30 * SECOND;
/** The clock of this computer and the server's are never quite the same. */
const CLOCKS_APART = 10 * MINUTE;
/** He is sad about one lost order, not about each of a row. */
const SAD_AGAIN = MINUTE;
/** What makes the list of new orders worth a dance when it is empty: this many of them, and not every few minutes. */
const DANCES_FOR = 3;
const DANCES_AGAIN = 30 * MINUTE;
/** One reminder at a time, and none about an order nobody will call any more. */
const REMINDS_AGAIN = 5 * MINUTE;
const TOO_OLD = 48 * HOUR;

const UNCONFIRMED: ReadonlySet<OrderStatus> = new Set(["new", "contacted", "no_response", "pending_checkout"]);
const LOST: ReadonlySet<OrderStatus> = new Set(["cancelled", "rejected"]);

/** What he hears when an order goes from one status to another. Null: he has nothing to say about it. */
function changeOf(order: Order, before: OrderStatus, sincePress: number): News["what"] | null {
    const { status } = order;
    if (LOST.has(status)) return LOST.has(before) ? null : "lost";
    // Only money that is really the shop's: no returns, replacements or tests.
    if (status === "completed") return ORDER_CHIP_PREDICATES.completed(order) && !order.is_test ? "paid" : null;
    if (status === "in_transit") return (UNCONFIRMED.has(before) || before === "confirmed") && sincePress < OWN_SENDING ? "sent" : null;
    if (sincePress >= OWN_CHANGE || !UNCONFIRMED.has(before)) return null;
    if (status === "confirmed") return "confirmed";
    return status === "no_response" ? "unanswered" : null;
}

/**
 * What happens to the shop's orders, as Bimo hears it. He is shown every list
 * of orders the page gets, and tells what changed since he last saw each of
 * them. What was there before him is no news.
 */
export class OrderNews {
    private readonly known = new Map<string, OrderStatus>();
    private readonly reminded = new Set<string>();
    private handled = 0;
    private lastSad = -Infinity;
    private lastDance = -Infinity;
    private lastReminder = -Infinity;

    /** `orders`: what the page holds as he comes. */
    constructor(
        orders: readonly Order[],
        private readonly start: number,
    ) {
        for (const { id, status } of orders) this.known.set(id, status);
    }

    /** `sincePress`: how long ago the merchant pressed something. `isList`: these are all the orders of the page, not a few of them. */
    hears(orders: readonly Order[], { now, sincePress, isList }: { now: number; sincePress: number; isList: boolean }): News[] {
        const news = new Map<News["what"], News>();
        let handled = 0;
        for (const order of orders) {
            const before = this.known.get(order.id);
            if (before === order.status) continue;
            this.known.set(order.id, order.status);
            if (order.is_return) continue;
            if (before === "new") handled += 1;
            const what = before ? changeOf(order, before, sincePress) : this.isNew(order) ? "new" : null;
            if (what) news.set(what, { what, ledge: news.get(what)?.ledge ?? order.id, count: (news.get(what)?.count ?? 0) + 1 });
        }
        if (news.has("lost")) {
            if (now - this.lastSad < SAD_AGAIN) news.delete("lost");
            else this.lastSad = now;
        }
        if (handled > 0 && sincePress < OWN_CHANGE) {
            this.handled += handled;
            const isDone = isList && !orders.some(ORDER_CHIP_PREDICATES.new);
            if (isDone && this.handled >= DANCES_FOR && now - this.lastDance > DANCES_AGAIN) {
                this.handled = 0;
                this.lastDance = now;
                news.set("cleared", { what: "cleared" });
            }
        }
        return [...news.values()];
    }

    /** An order that waits too long, out of those the merchant sees right now. Each is told once. */
    late(orders: readonly Order[], shown: readonly string[], now: number): News | null {
        if (now - this.lastReminder < REMINDS_AGAIN) return null;
        const order = orders.find((one) => shown.includes(one.id) && !this.reminded.has(one.id) && isLate(one, now));
        if (!order) return null;
        this.reminded.add(order.id);
        this.lastReminder = now;
        return { what: "late", ledge: order.id };
    }

    /** It came while he was here. Another date in the filter brings orders he never saw, but no new ones. */
    private isNew({ status, created_at }: Order): boolean {
        return status === "new" && Date.parse(created_at) > this.start - CLOCKS_APART;
    }
}

/** Nobody touched it for as long as the cards call fresh, and it is not parked for a later day. */
function isLate({ status, created_at, scheduled_date, is_return }: Order, now: number): boolean {
    if (status !== "new" || is_return || now - Date.parse(created_at) > TOO_OLD) return false;
    const urgency = getAgeUrgency(status, created_at, scheduled_date);
    return urgency !== "fresh" && urgency !== "scheduled" && urgency !== "none";
}
