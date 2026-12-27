import type { Order } from "@/types/order";
import { nextStepOf } from "./next-step";

/**
 * What the bottom of an open order offers on a phone. One order waits for one
 * thing, so one of these shows at a time:
 * - `call`: ring the customer first.
 * - `outcome`: the call was made, what came of it?
 * - `step`: the parcel moves one step on.
 * - `refund`: money is on its way back, did it reach the customer?
 * - `rest`: the order waits for nothing; only the ways to reach the customer.
 */
export type PhoneDock =
    | { kind: "call" }
    | { kind: "outcome" }
    | { kind: "step"; next: Order["status"] }
    | { kind: "refund" }
    | { kind: "rest" };

type DockOrder = Pick<Order, "status" | "is_test"> & Partial<Pick<Order, "is_return">>;

/** Orders that start with ringing the customer. */
const TO_CALL: ReadonlySet<Order["status"]> = new Set(["new", "no_response", "pending_checkout"]);

export function phoneDockOf(order: DockOrder): PhoneDock {
    const isReturn = Boolean(order.is_return);
    if (isReturn && order.status === "return_pending") return { kind: "refund" };
    if (!isReturn && TO_CALL.has(order.status)) return { kind: "call" };
    if (!isReturn && order.status === "contacted") return { kind: "outcome" };
    const next = nextStepOf(order, isReturn);
    return next ? { kind: "step", next } : { kind: "rest" };
}

/** What a call can end in, best first. The status the order already has is not an answer. */
export function callOutcomesOf(order: Pick<Order, "status">): { main: "confirmed"; others: ("contacted" | "no_response" | "cancelled")[] } {
    const others = (["contacted", "no_response", "cancelled"] as const).filter((status) => status !== order.status);
    return { main: "confirmed", others };
}
