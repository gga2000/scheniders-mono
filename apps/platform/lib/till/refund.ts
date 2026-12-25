import type { TillRefundRule } from "@/hooks/use-till";
import { todayBaghdadDayKey } from "@/lib/order-revenue";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Why a refund needs a manager's PIN; null when the cashier may give it alone. Mirrors till_refund. */
export function refundPinReason(
    rule: Pick<TillRefundRule, "is_manager" | "pin_always" | "return_days">,
    soldAt: string,
    now: Date = new Date(),
): "always" | "late" | null {
    if (rule.is_manager) return null;
    const days = (Date.parse(todayBaghdadDayKey(now)) - Date.parse(todayBaghdadDayKey(new Date(soldAt)))) / DAY_MS;
    if (days > rule.return_days) return "late";
    return rule.pin_always ? "always" : null;
}
