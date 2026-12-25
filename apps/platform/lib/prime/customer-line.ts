import { fillName, savedName } from "@/lib/greeting-name";
import type { PrimeShipmentView } from "@/lib/prime/chip-state";
import { primePostponedDay } from "@/lib/prime/next-step";
import { primeTrack } from "@/lib/prime/track";
import type { Locale } from "@/lib/i18n";
import { formatPrimeDay } from "@/lib/prime/when";
import { formatCount } from "@/lib/utils";

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** Where the parcel is, as the shop tells its customer (`prime.tell.<stage>`). */
export type PrimeTellStage = "packed" | "branch" | "road" | "driver" | "postponed" | "postponedDay" | "tried" | "delivered";

/** The stage to tell; null for a parcel that is cancelled or coming back, where the shop decides what to say. */
export function primeTellStage(view: PrimeShipmentView): PrimeTellStage | null {
    const { state, stop } = primeTrack(view);
    if (state === "cancelled" || state === "returning") return null;
    if (state === "delivered") return "delivered";
    if (state === "postponed") return primePostponedDay(view) === null ? "postponed" : "postponedDay";
    // A refused edit is between the shop and Prime: only a failed visit is the customer's news.
    if (state === "needs_you" && view.stepCode === "RTN_WITHAGENT") return "tried";
    return stop === 0 ? "packed" : stop === 1 ? "branch" : stop === 2 ? "road" : "driver";
}

/** A ready line that answers «وين طلبي؟» (ideas k1, k2); null when there is nothing plain to tell. */
export function primeCustomerLine(
    view: PrimeShipmentView,
    order: { customer_name: string; order_id: string },
    cash: number,
    t: Translate,
    language: Locale,
    now: number,
): string | null {
    const stage = primeTellStage(view);
    if (stage === null) return null;
    const day = primePostponedDay(view);
    const line = fillName(t(`prime.tell.${stage}`, { order: order.order_id, day: day ? formatPrimeDay(day, language, now) : "" }), savedName(order.customer_name)).trim();
    // The amount matters while the parcel is still to be paid for at the door.
    return stage !== "delivered" && cash > 0 ? `${line} ${t("prime.tell.amount", { amount: formatCount(Math.round(cash)) })}` : line;
}
