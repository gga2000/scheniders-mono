import type { PrimeShipmentView } from "@/lib/prime/chip-state";
import type { PrimeWorkKind } from "@/lib/prime/work";

/** What the shop does next about a parcel; `letback` stops the calls and lets Prime bring it back; `close` marks our order delivered; `fix` opens the order to put its price or pieces right. */
export type PrimeNextAction = "resend" | "call" | "whatsapp" | "ask" | "letback" | "close" | "fix";

/** Why that step, one line under the row (`prime.next.<why>`). */
export type PrimeNextWhy =
    | "twice"
    | "refused"
    | "address"
    | "addressIn"
    | "phoneOff"
    | "messaged"
    | "noAnswer"
    | "price"
    | "wrongItem"
    | "already"
    | "dayCame"
    | "dayLater"
    | "dayUnknown"
    | "again"
    | "confirm"
    | "cancelled"
    | "late"
    | "stuck"
    | "notPicked"
    | "settled"
    | "amountDiffers"
    | "ask";

export interface PrimeNextStep {
    action: PrimeNextAction;
    why: PrimeNextWhy;
}

/** The customer said no: a third trip only costs time. */
const REFUSED = new Set(["DENIED", "DENIEDARRIVAL", "CUST_REFUSED"]);
/** The place is wrong: ask for the right one before another trip. */
const WRONG_PLACE = new Set(["RCV_DIFFERENT_STATE", "RCV_DIFFERENT_FDE"]);
/** Out of reach by phone: a WhatsApp gets read later, a call does not. */
const PHONE_OFF = new Set(["CLS", "PHONE_NOT_INSERVICE", "NO_WE", "CUST_NOT_AVAILABLE", "BLOC_K"]);
/** The customer wants it, on another day. */
const ANOTHER_DAY = new Set(["AWAY_NOONETO_RCV", "WILL_RCV_LATERFROMSNDR"]);

/** The day (YYYY-MM-DD) Prime put the parcel off to, or null when it named none. */
export function primePostponedDay(view: Pick<PrimeShipmentView, "postponedTo">): string | null {
    return /^\d{4}-\d{2}-\d{2}/.exec(view.postponedTo ?? "")?.[0] ?? null;
}

/** We asked for another trip and that one failed as well. */
export function primeFailedTwice(view: Pick<PrimeShipmentView, "resentAt" | "statusChangedAt">, kind: PrimeWorkKind): boolean {
    if (view.resentAt === null || view.statusChangedAt === null) return false;
    return (kind === "failed" || kind === "returning") && Date.parse(view.statusChangedAt) > Date.parse(view.resentAt);
}

/** The step for a parcel whose delivery failed or was put off, by Prime's own reason. */
function stepForReason(kind: PrimeWorkKind, view: PrimeShipmentView, today: string): PrimeNextStep | null {
    const reason = (view.returnReason ?? view.postponeReason)?.trim() ?? "";
    if (REFUSED.has(reason)) return { action: "letback", why: "refused" };
    if (reason === "ITMS_RCV_ALREADY") return { action: "ask", why: "already" };
    if (primeFailedTwice(view, kind)) return { action: "call", why: "twice" };
    if (WRONG_PLACE.has(reason)) return { action: "whatsapp", why: "address" };
    if (reason === "NO_ANSWER") return { action: "call", why: "noAnswer" };
    if (reason === "PRICE_DIFF") return { action: "call", why: "price" };
    if (reason === "NOT_CORRECT_SIZE") return { action: "call", why: "wrongItem" };
    if (kind === "postponed" || ANOTHER_DAY.has(reason)) {
        const day = primePostponedDay(view);
        if (day === null) return { action: "whatsapp", why: "dayUnknown" };
        return day <= today ? { action: "call", why: "dayCame" } : { action: "whatsapp", why: "dayLater" };
    }
    if (PHONE_OFF.has(reason)) {
        const messaged = view.warnedAt !== null && (view.statusChangedAt === null || Date.parse(view.warnedAt) >= Date.parse(view.statusChangedAt));
        return messaged ? { action: "resend", why: "messaged" } : { action: "whatsapp", why: "phoneOff" };
    }
    return null;
}

const ASK_PRIME: Partial<Record<PrimeWorkKind, PrimeNextWhy>> = {
    confirm: "confirm",
    cancelled_by_prime: "cancelled",
    late: "late",
    stuck: "stuck",
    not_picked: "notPicked",
};

/**
 * The one step that fits the parcel best and why (delivery page idea w1).
 * A new address the customer just sent comes first: the parcel can go out with it.
 * A step that cannot be done (no phone, Prime takes no resend) falls back to
 * sending again, then to asking Prime.
 */
export function primeNextStep(
    kind: PrimeWorkKind,
    view: PrimeShipmentView,
    { canResend, hasPhone, today, newAddress = false, amountAgrees = false }: { canResend: boolean; hasPhone: boolean; today: string; newAddress?: boolean; amountAgrees?: boolean },
): PrimeNextStep {
    if (kind === "settle") return amountAgrees ? { action: "close", why: "settled" } : { action: "fix", why: "amountDiffers" };
    const askWhy = ASK_PRIME[kind];
    if (askWhy) return { action: "ask", why: askWhy };
    if (newAddress) return { action: canResend ? "resend" : "ask", why: "addressIn" };
    const step = stepForReason(kind, view, today);
    const possible = step !== null && (step.action === "resend" ? canResend : step.action === "call" || step.action === "whatsapp" ? hasPhone : true);
    if (step && possible) return step;
    return canResend ? { action: "resend", why: "again" } : { action: "ask", why: "ask" };
}
