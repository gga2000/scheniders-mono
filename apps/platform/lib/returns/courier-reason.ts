import type { PrimeShipmentView } from "@/lib/prime/chip-state";
import { primeReasonIsUnknownCode, primeReasonLabel } from "@/lib/prime/reasons";
import { primeTrack } from "@/lib/prime/track";

/**
 * Why the courier says the parcel came back, ready to file as the return's
 * reason, so the returns desk does not ask for one again. Only for a parcel
 * the courier is bringing back (or failed to deliver); null when there is no
 * parcel, it was pulled back by the store, the courier gave no reason, or the
 * reason is a code we have no words for (the desk asks, as before).
 */
export function courierReturnReason(view: PrimeShipmentView | null | undefined): string | null {
    if (!view || view.cancelledAt !== null) return null;
    const { state } = primeTrack(view);
    if (state !== "returning" && state !== "needs_you" && state !== "cancelled") return null;
    const raw = (view.returnReason ?? view.postponeReason)?.trim();
    if (!raw || primeReasonIsUnknownCode(raw)) return null;
    return primeReasonLabel(raw);
}
